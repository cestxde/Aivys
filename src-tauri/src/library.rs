use crate::artists::{ArtistRules, Splitter};
use crate::db::{CachedFile, LibraryDb, ScannedTrack};
use crate::store::commands::{artist_rules, include_mp4, open_store, with_library_index};
use crate::store::fsio::now_unix;
use crate::store::index::{added_at_path, load_added_at, save_added_at};
use crate::track::{read_modified, read_track, Track};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::UNIX_EPOCH;
use tauri::Manager;
use walkdir::WalkDir;

/// File extensions we attempt to read. Covers the formats whose (most) tag
/// capabilities overlap with MP3 and that `lofty` can parse. `.mp4` is left
/// out on purpose: video files often share it; enable via library settings.
const AUDIO_EXTENSIONS: &[&str] = &[
    "mp3", "flac", "m4a", "m4b", "ogg", "oga", "opus", "wav", "aiff", "aif", "ape", "wv",
    "mpc", "spx", "aac",
];

pub(crate) fn is_audio_file(path: &Path, include_mp4: bool) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            let lower = ext.to_ascii_lowercase();
            if lower == "mp4" {
                return include_mp4;
            }
            AUDIO_EXTENSIONS.iter().any(|candidate| *candidate == lower)
        })
        .unwrap_or(false)
}

/// One scan (or tag edit) at a time: two at once would race on the index and
/// the added-at store (e.g. a rescan requested while one is running).
pub(crate) fn scan_lock() -> MutexGuard<'static, ()> {
    static SCAN: Mutex<()> = Mutex::new(());
    SCAN.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn resolve_covers_dir(app: &tauri::AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("covers"))
        .unwrap_or_else(|_| std::env::temp_dir().join("aivys-covers"))
}

/// An audio file found by the walk, with what change detection needs.
struct FoundFile {
    path: PathBuf,
    rel_key: String,
    mtime_ns: i64,
    size: i64,
    date_created: u64,
}

fn mtime_ns(meta: &std::fs::Metadata) -> i64 {
    meta.modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_nanos() as i64)
        .unwrap_or(0)
}

/// A sync-conflict copy (`song.sync-conflict-<date>-<device>.mp3`).
fn is_conflict_copy(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| crate::store::conflicts::canonical_name(name).is_some())
}

/// A folder whose name starts with a dot.
fn is_hidden_dir(entry: &walkdir::DirEntry) -> bool {
    entry.file_type().is_dir() && entry.file_name().to_str().is_some_and(|name| name.starts_with('.'))
}

/// Walk the library and resolve each file's stable "date added", updating the
/// "added-at" store.
fn find_files(base: &Path, include_mp4: bool) -> Vec<FoundFile> {
    let store_path = added_at_path(base);

    // A missing store means this is the first time the folder is scanned: seed
    // `firstSeen` from each file's mtime so we don't lose the existing history.
    // Once the store exists, files it doesn't know about are genuinely new, so
    // we stamp them with `now()`. Either way, existing entries are never
    // changed, so metadata edits (which touch mtime) don't move tracks around.
    let store_exists = store_path.exists();
    let mut added_at = load_added_at(&store_path);
    let now = now_unix();
    let mut changed = false;

    let mut files = Vec::new();

    // Hidden folders are not the library's: `.aivys`, and a sync tool's own
    // (Syncthing keeps old versions of changed files in `.stversions`).
    let walk = WalkDir::new(base)
        .into_iter()
        .filter_entry(|entry| entry.depth() == 0 || !is_hidden_dir(entry));
    for entry in walk.filter_map(|e| e.ok()) {
        let path = entry.path();

        // A sync tool's conflict copy of a track is not a track of its own.
        if !path.is_file() || !is_audio_file(path, include_mp4) || is_conflict_copy(path) {
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };

        // Store the key relative to the library root so it is stable across
        // devices (absolute paths differ between machines).
        let rel_key = path
            .strip_prefix(base)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");

        let date_created = match added_at.get(&rel_key) {
            Some(existing) => *existing,
            None => {
                let first_seen = if store_exists { now } else { read_modified(path) };
                added_at.insert(rel_key.clone(), first_seen);
                changed = true;
                first_seen
            }
        };

        files.push(FoundFile {
            path: path.to_path_buf(),
            rel_key,
            mtime_ns: mtime_ns(&meta),
            size: meta.len() as i64,
            date_created,
        });
    }

    if changed || !store_exists {
        save_added_at(&store_path, &added_at);
    }

    files
}

fn read_found(file: &FoundFile, covers_dir: &Path, splitter: &Splitter) -> Option<Track> {
    let mut track = read_track(&file.path, covers_dir, file.date_created, splitter)?;
    track.rel_path = file.rel_key.clone();
    track.file_size = file.size as u64;
    Some(track)
}

/// What a scan must write into the index after reading tags of changed files.
struct ScanPlan {
    upserts: Vec<ScannedTrack>,
    added_at_updates: Vec<(String, u64)>,
    removed: Vec<String>,
}

/// Decide which files to re-read and read their tags. Does not touch the index,
/// so the store lock need not be held across slow tag I/O.
fn plan_scan(
    mut cached: HashMap<String, CachedFile>,
    files: &[FoundFile],
    covers_dir: &Path,
    rules: &ArtistRules,
) -> ScanPlan {
    let splitter = Splitter::new(rules);
    let mut upserts = Vec::new();
    let mut added_at_updates = Vec::new();
    // Files that vanished, plus files that changed but can no longer be read.
    let mut removed = Vec::new();

    for file in files {
        let fresh = cached.remove(&file.rel_key).filter(|entry| {
            entry.mtime_ns == file.mtime_ns
                && entry.size == file.size
                && entry.cover_path.as_deref().map_or(true, |cover| Path::new(cover).exists())
        });

        match fresh {
            Some(entry) => {
                // "Date added" can still move, e.g. merged from another device.
                if entry.added_at != file.date_created {
                    added_at_updates.push((file.rel_key.clone(), file.date_created));
                }
            }
            None => match read_found(file, covers_dir, &splitter) {
                Some(track) => upserts.push(ScannedTrack {
                    track,
                    mtime_ns: file.mtime_ns,
                    size: file.size,
                }),
                None => removed.push(file.rel_key.clone()),
            },
        }
    }
    removed.extend(cached.into_keys());

    log::info!(
        "scan: {} files, {} re-read, {} removed",
        files.len(),
        upserts.len(),
        removed.len()
    );
    ScanPlan { upserts, added_at_updates, removed }
}

fn apply_scan_plan(
    db: &mut LibraryDb,
    base: &Path,
    plan: &ScanPlan,
    rules: &ArtistRules,
) -> rusqlite::Result<Vec<Track>> {
    let started = std::time::Instant::now();
    db.apply_scan(&plan.upserts, &plan.added_at_updates, &plan.removed)?;
    db.derive_artists(rules, !plan.upserts.is_empty() || !plan.removed.is_empty())?;
    let tracks = db.load_tracks(base)?;
    log::info!("scan: index updated and read in {:?}", started.elapsed());
    Ok(tracks)
}

/// Scan through the index: only files that are new or changed since the last
/// scan (by mtime and size), or whose cached cover is gone, have their tags
/// read again. Artists of cached files follow `rules` without a re-read.
#[cfg(test)]
fn scan_cached(
    db: &mut LibraryDb,
    base: &Path,
    files: &[FoundFile],
    covers_dir: &Path,
    rules: &ArtistRules,
) -> rusqlite::Result<Vec<Track>> {
    let plan = plan_scan(db.cached_files()?, files, covers_dir, rules);
    apply_scan_plan(db, base, &plan, rules)
}

fn scan_without_index(files: &[FoundFile], covers_dir: &Path, rules: &ArtistRules) -> Vec<Track> {
    let splitter = Splitter::new(rules);
    files.iter().filter_map(|file| read_found(file, covers_dir, &splitter)).collect()
}

/// Walk + update using the open library's index connection (no second `open`).
fn do_scan_with_open_index(
    app: &tauri::AppHandle,
    base_path: &str,
    covers_dir: &Path,
    rules: &ArtistRules,
    include_mp4: bool,
) -> Vec<Track> {
    let base = Path::new(base_path);
    let started = std::time::Instant::now();
    let files = find_files(base, include_mp4);
    log::info!("scan: walked {} files in {:?}", files.len(), started.elapsed());

    let cached = match with_library_index(app, |db| db.cached_files()) {
        Some(Ok(cached)) => cached,
        Some(Err(err)) => {
            log::warn!("library index failed, scanning without it: {err}");
            return scan_without_index(&files, covers_dir, rules);
        }
        None => {
            log::warn!("library index unavailable, scanning without it");
            return scan_without_index(&files, covers_dir, rules);
        }
    };

    let plan = plan_scan(cached, &files, covers_dir, rules);
    match with_library_index(app, |db| apply_scan_plan(db, base, &plan, rules)) {
        Some(Ok(tracks)) => tracks,
        Some(Err(err)) => {
            log::warn!("library index failed, scanning without it: {err}");
            scan_without_index(&files, covers_dir, rules)
        }
        None => {
            log::warn!("library index unavailable, scanning without it");
            scan_without_index(&files, covers_dir, rules)
        }
    }
}

/// The blocking part of a scan for tests (and any caller without an open store):
/// may open its own index connection under `app_data`.
#[cfg(test)]
fn do_scan(
    base_path: &str,
    covers_dir: &Path,
    app_data: Option<&Path>,
    rules: &ArtistRules,
    include_mp4: bool,
) -> Vec<Track> {
    let base = Path::new(base_path);
    let started = std::time::Instant::now();
    let files = find_files(base, include_mp4);
    log::info!("scan: walked {} files in {:?}", files.len(), started.elapsed());

    let db = app_data.and_then(|app_data| match LibraryDb::open(app_data, base) {
        Ok(db) => Some(db),
        Err(err) => {
            log::warn!("cannot open library index: {err}");
            None
        }
    });
    if let Some(mut db) = db {
        match scan_cached(&mut db, base, &files, covers_dir, rules) {
            Ok(tracks) => return tracks,
            Err(err) => log::warn!("library index failed, scanning without it: {err}"),
        }
    }

    scan_without_index(&files, covers_dir, rules)
}

/// Opens the library's `.aivys/` store and lets the page load the files of the
/// library: what a scan starts with, and what showing the index without one
/// needs too.
fn open_library(app: &tauri::AppHandle, base_path: &str, covers_dir: &Path) {
    // Open `.aivys/` first: it merges sync conflicts (including
    // added-at.json) before the scan reads them.
    let started = std::time::Instant::now();
    if let Err(err) = open_store(app, Path::new(base_path)) {
        log::warn!("cannot open .aivys store: {err}");
    }
    log::info!("scan: store opened in {:?}", started.elapsed());
    // The page may load files of the open library only (tracks, and
    // playlist covers in .aivys) and of the cover cache.
    for dir in [Path::new(base_path), covers_dir] {
        if let Err(err) = app.asset_protocol_scope().allow_directory(dir, true) {
            log::warn!("cannot allow {} for the asset protocol: {err}", dir.display());
        }
    }
    crate::library_watch::ensure_library_watch(app, Path::new(base_path));
}

/// `reuse_store`: the library was opened already (`cached_tracks`), this scan
/// only checks its files.
#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn scan_directory(app: tauri::AppHandle, base_path: String, reuse_store: Option<bool>) -> Vec<Track> {
    let covers_dir = resolve_covers_dir(&app);

    // Run the blocking filesystem/tag work off the UI thread so the webview
    // stays responsive (spinner keeps animating) during a large scan.
    tauri::async_runtime::spawn_blocking(move || {
        let _scanning = scan_lock();
        if !reuse_store.unwrap_or(false) {
            open_library(&app, &base_path, &covers_dir);
        }
        do_scan_with_open_index(
            &app,
            &base_path,
            &covers_dir,
            &artist_rules(&app),
            include_mp4(&app),
        )
    })
    .await
    .unwrap_or_default()
}

/// The library as the index has it from the last scan, without walking the
/// folder: for showing it at once, while `scan_directory` (with `reuseStore`)
/// checks the files after. Opens the library as a scan does. Empty when
/// nothing is indexed yet.
#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn cached_tracks(app: tauri::AppHandle, base_path: String) -> Vec<Track> {
    let covers_dir = resolve_covers_dir(&app);

    tauri::async_runtime::spawn_blocking(move || {
        let _scanning = scan_lock();
        open_library(&app, &base_path, &covers_dir);
        let base = Path::new(&base_path);
        let started = std::time::Instant::now();
        let tracks = with_library_index(&app, |db| {
            db.load_tracks(base).unwrap_or_else(|err| {
                log::warn!("cannot read the library index: {err}");
                Vec::new()
            })
        })
        .unwrap_or_else(|| {
            log::warn!("library index unavailable");
            Vec::new()
        });
        log::info!("scan: {} tracks from the index in {:?}", tracks.len(), started.elapsed());
        tracks
    })
    .await
    .unwrap_or_default()
}

/// The open library after files in it were changed here (tags edited): the
/// index re-reads just those. The caller holds [`scan_lock`].
pub(crate) fn rescan_library(app: &tauri::AppHandle, root: &Path) -> Vec<Track> {
    let covers_dir = resolve_covers_dir(app);
    do_scan_with_open_index(
        app,
        &root.to_string_lossy(),
        &covers_dir,
        &artist_rules(app),
        include_mp4(app),
    )
}

/// Returns true if `path` exists and is a directory.
#[tauri::command]
pub(crate) fn validate_directory(path: String) -> bool {
    std::path::Path::new(&path).is_dir()
}

/// Write UTF-8 text to `path` (create or overwrite), making parent dirs if needed.
#[tauri::command]
pub(crate) fn write_text_file(path: String, contents: String) -> Result<(), String> {
    let path = std::path::Path::new(&path);
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
        }
    }
    std::fs::write(path, contents).map_err(|err| err.to_string())
}

/// One audio file to copy into an export folder (`file_name` is the basename only).
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ExportTrackFile {
    pub source: String,
    pub file_name: String,
}

/// Result of [`export_tracks_to_folder`].
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ExportFolderResult {
    pub path: String,
    pub copied: u32,
}

/// Create `parent/folder_name` (or `folder_name (2)` … if taken), copy each track
/// into it, and optionally write a UTF-8 playlist file beside them.
#[tauri::command]
pub(crate) fn export_tracks_to_folder(
    parent: String,
    folder_name: String,
    files: Vec<ExportTrackFile>,
    playlist_file_name: Option<String>,
    playlist_contents: Option<String>,
) -> Result<ExportFolderResult, String> {
    let parent = std::path::Path::new(&parent);
    if !parent.is_dir() {
        return Err("destination is not a folder".into());
    }
    let name = folder_name.trim();
    if name.is_empty() {
        return Err("folder name is empty".into());
    }

    let mut dest = parent.join(name);
    if dest.exists() {
        let mut n = 2u32;
        loop {
            let candidate = parent.join(format!("{name} ({n})"));
            if !candidate.exists() {
                dest = candidate;
                break;
            }
            n = n.saturating_add(1);
            if n > 10_000 {
                return Err("could not find a free folder name".into());
            }
        }
    }
    std::fs::create_dir_all(&dest).map_err(|err| err.to_string())?;

    let mut copied = 0u32;
    for file in &files {
        let from = std::path::Path::new(&file.source);
        if !from.is_file() {
            return Err(format!("missing file: {}", file.source));
        }
        // Reject path separators in the basename so copies stay inside `dest`.
        let base = std::path::Path::new(&file.file_name)
            .file_name()
            .ok_or_else(|| format!("bad file name: {}", file.file_name))?;
        let to = dest.join(base);
        std::fs::copy(from, &to).map_err(|err| format!("{}: {err}", file.source))?;
        copied += 1;
    }

    if let (Some(name), Some(contents)) = (playlist_file_name.as_ref(), playlist_contents.as_ref()) {
        let base = std::path::Path::new(name)
            .file_name()
            .ok_or_else(|| format!("bad playlist file name: {name}"))?;
        std::fs::write(dest.join(base), contents).map_err(|err| err.to_string())?;
    }

    Ok(ExportFolderResult {
        path: dest.to_string_lossy().into_owned(),
        copied,
    })
}

/// Read a UTF-8 text file (M3U import and similar).
#[tauri::command]
pub(crate) fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|err| err.to_string())
}

/// The folders directly in `path`, by name, hidden ones (`.name`) left out:
/// the in-app folder browser of platforms without a folder dialog (Android).
#[tauri::command]
pub(crate) fn list_folders(path: String) -> Result<Vec<String>, String> {
    let mut names: Vec<String> = std::fs::read_dir(&path)
        .map_err(|err| err.to_string())?
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| !name.starts_with('.'))
        .collect();
    names.sort_by_key(|name| name.to_lowercase());
    Ok(names)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_visible_folders_by_name() {
        let dir = std::env::temp_dir().join(format!("aivys-folders-{}", crate::store::new_uuid()));
        for name in ["b", "A", ".hidden"] {
            std::fs::create_dir_all(dir.join(name)).unwrap();
        }
        std::fs::write(dir.join("file.mp3"), b"").unwrap();
        assert_eq!(list_folders(dir.to_string_lossy().into_owned()).unwrap(), ["A", "b"]);
        assert!(list_folders(dir.join("missing").to_string_lossy().into_owned()).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A tiny valid PCM WAV file with `samples` silent 16-bit mono samples.
    fn write_wav(path: &Path, samples: u32) {
        let data_len = samples * 2;
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"RIFF");
        bytes.extend_from_slice(&(36 + data_len).to_le_bytes());
        bytes.extend_from_slice(b"WAVEfmt ");
        bytes.extend_from_slice(&16u32.to_le_bytes());
        bytes.extend_from_slice(&1u16.to_le_bytes()); // PCM
        bytes.extend_from_slice(&1u16.to_le_bytes()); // mono
        bytes.extend_from_slice(&8000u32.to_le_bytes());
        bytes.extend_from_slice(&16000u32.to_le_bytes());
        bytes.extend_from_slice(&2u16.to_le_bytes());
        bytes.extend_from_slice(&16u16.to_le_bytes());
        bytes.extend_from_slice(b"data");
        bytes.extend_from_slice(&data_len.to_le_bytes());
        bytes.resize(bytes.len() + data_len as usize, 0);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, bytes).unwrap();
    }

    #[test]
    fn rescan_reads_only_changed_files() {
        let base = std::env::temp_dir().join(format!("aivys-scan-test-{}", crate::store::new_uuid()));
        let root = base.join("library");
        let app_data = base.join("app-data");
        let covers = app_data.join("covers");
        write_wav(&root.join("Artist").join("one.wav"), 8000);
        write_wav(&root.join("two.wav"), 8000);
        // A sync tool's old version, in a hidden folder: not a track.
        write_wav(&root.join(".stversions").join("two~20261028-120000.wav"), 8000);
        // Its conflict copy: not a track either.
        write_wav(&root.join("two.sync-conflict-20261028-120000-ABC1234.wav"), 8000);
        let root_str = root.to_string_lossy().into_owned();

        let tracks = do_scan(&root_str, &covers, Some(&app_data), &ArtistRules::default(), false);
        assert_eq!(tracks.len(), 2);
        assert_eq!(tracks[0].rel_path, "Artist/one.wav");
        assert_eq!(tracks[0].path, root.join("Artist").join("one.wav").to_string_lossy());

        // Mark the cached rows; a file that is re-read loses the mark.
        let conn = rusqlite::Connection::open(crate::db::db_path(&app_data, &root)).unwrap();
        conn.execute("UPDATE tracks SET title = 'cached'", []).unwrap();
        drop(conn);

        write_wav(&root.join("two.wav"), 16000);
        std::fs::remove_file(root.join("Artist").join("one.wav")).unwrap();
        write_wav(&root.join("three.wav"), 8000);

        let tracks = do_scan(&root_str, &covers, Some(&app_data), &ArtistRules::default(), false);
        let titles: Vec<(&str, Option<&str>)> = tracks
            .iter()
            .map(|t| (t.rel_path.as_str(), t.title.as_deref()))
            .collect();
        assert_eq!(titles, vec![("three.wav", None), ("two.wav", None)]);
        assert_eq!(tracks[1].duration, 2);

        write_wav(&root.join("four.wav"), 8000);
        let conn = rusqlite::Connection::open(crate::db::db_path(&app_data, &root)).unwrap();
        conn.execute("UPDATE tracks SET title = 'cached'", []).unwrap();
        drop(conn);
        let tracks = do_scan(&root_str, &covers, Some(&app_data), &ArtistRules::default(), false);
        let cached = tracks.iter().filter(|t| t.title.as_deref() == Some("cached")).count();
        assert_eq!(cached, 2, "unchanged files must come from the index");

        let _ = std::fs::remove_dir_all(&base);
    }
}
