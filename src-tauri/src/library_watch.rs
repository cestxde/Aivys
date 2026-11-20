//! Desktop-only: watch the open library folder and tell the page when files change.

use crate::library::is_audio_file;
use crate::store::commands::include_mp4;
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const DEBOUNCE: Duration = Duration::from_millis(1_500);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LibraryChanged {
    path: String,
}

struct WatchState {
    root: PathBuf,
    /// Dropping the watcher unsubscribes.
    _watcher: RecommendedWatcher,
    /// Set false to stop the debounce thread.
    alive: std::sync::Arc<AtomicBool>,
}

static STATE: OnceLock<Mutex<Option<WatchState>>> = OnceLock::new();

fn state() -> &'static Mutex<Option<WatchState>> {
    STATE.get_or_init(|| Mutex::new(None))
}

/// Path is under a `.…` directory (e.g. `.aivys`), which the scan also skips.
fn under_hidden_dir(path: &Path, root: &Path) -> bool {
    let Ok(rel) = path.strip_prefix(root) else {
        return path.components().any(|c| {
            c.as_os_str()
                .to_str()
                .is_some_and(|name| name.starts_with('.'))
        });
    };
    rel.components().any(|c| {
        c.as_os_str()
            .to_str()
            .is_some_and(|name| name.starts_with('.'))
    })
}

fn event_matters(paths: &[PathBuf], root: &Path, allow_mp4: bool) -> bool {
    for path in paths {
        if under_hidden_dir(path, root) {
            continue;
        }
        // Directory create/remove, or a deleted path (exists() false): rescan.
        if path.is_dir() || !path.exists() {
            return true;
        }
        if is_audio_file(path, allow_mp4) {
            return true;
        }
        // No extension yet (download in progress) — wait for the final name.
        if path.extension().is_none() {
            continue;
        }
    }
    false
}

/// Start (or restart) watching `root`. No-op when already watching the same path.
pub fn ensure_library_watch(app: &AppHandle, root: &Path) {
    let root = match std::fs::canonicalize(root).or_else(|_| Ok::<_, std::io::Error>(root.to_path_buf())) {
        Ok(p) => p,
        Err(err) => {
            log::warn!("library watch: cannot resolve {}: {err}", root.display());
            return;
        }
    };

    let mut guard = state().lock().unwrap_or_else(|p| p.into_inner());
    if guard.as_ref().is_some_and(|s| s.root == root) {
        return;
    }
    stop_locked(&mut guard);

    let (tx, rx) = mpsc::channel::<()>();
    let watch_root = root.clone();
    let allow_mp4 = include_mp4(app);
    let mut watcher = match RecommendedWatcher::new(
        move |result: Result<notify::Event, notify::Error>| {
            let Ok(event) = result else { return };
            // Access/open noise — ignore.
            if matches!(event.kind, EventKind::Access(_)) {
                return;
            }
            if !event_matters(&event.paths, &watch_root, allow_mp4) {
                return;
            }
            let _ = tx.send(());
        },
        notify::Config::default(),
    ) {
        Ok(w) => w,
        Err(err) => {
            log::warn!("library watch: cannot create watcher: {err}");
            return;
        }
    };

    if let Err(err) = watcher.watch(&root, RecursiveMode::Recursive) {
        log::warn!("library watch: cannot watch {}: {err}", root.display());
        return;
    }

    let alive = std::sync::Arc::new(AtomicBool::new(true));
    let alive_thread = alive.clone();
    let app = app.clone();
    let emit_root = root.clone();
    thread::Builder::new()
        .name("library-watch".into())
        .spawn(move || {
            let mut pending = false;
            let mut deadline = Instant::now();
            while alive_thread.load(Ordering::SeqCst) {
                let timeout = if pending {
                    deadline.saturating_duration_since(Instant::now())
                } else {
                    Duration::from_secs(60)
                };
                match rx.recv_timeout(timeout) {
                    Ok(()) => {
                        if !pending {
                            pending = true;
                            deadline = Instant::now() + DEBOUNCE;
                        } else {
                            deadline = Instant::now() + DEBOUNCE;
                        }
                    }
                    Err(mpsc::RecvTimeoutError::Timeout) => {
                        if pending && Instant::now() >= deadline {
                            pending = false;
                            let path = emit_root.to_string_lossy().into_owned();
                            log::info!("library watch: change in {path}");
                            let _ = app.emit("library-changed", LibraryChanged { path });
                        }
                    }
                    Err(mpsc::RecvTimeoutError::Disconnected) => break,
                }
            }
        })
        .ok();

    log::info!("library watch: watching {}", root.display());
    *guard = Some(WatchState {
        root,
        _watcher: watcher,
        alive,
    });
}

fn stop_locked(guard: &mut Option<WatchState>) {
    if let Some(prev) = guard.take() {
        prev.alive.store(false, Ordering::SeqCst);
        log::info!("library watch: stopped {}", prev.root.display());
    }
}

/// Stop watching (library closed / picker).
pub fn stop_library_watch() {
    let mut guard = state().lock().unwrap_or_else(|p| p.into_inner());
    stop_locked(&mut guard);
}

#[tauri::command(rename_all = "camelCase")]
pub fn stop_watching_library() {
    stop_library_watch();
}
