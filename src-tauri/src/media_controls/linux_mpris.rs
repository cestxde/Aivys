//! Linux MPRIS backend (Plasma / GNOME media keys and now-playing).

use super::{emit_media_control, MediaBackend, MediaState};
use souvlaki::{MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig};
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{App, AppHandle};

pub struct LinuxMpris;

impl MediaBackend for LinuxMpris {
	fn install(app: &App) {
		install_inner(app);
	}

	fn update(state: &MediaState) {
		update_inner(state);
	}
}

struct Session {
	controls: MediaControls,
	/// Last path we pushed metadata for (avoid redrawing art every tick).
	shown: Option<String>,
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

fn install_inner(app: &App) {
	let config = PlatformConfig {
		dbus_name: "aivys",
		display_name: "Aivys",
		hwnd: None,
	};
	let mut controls = match MediaControls::new(config) {
		Ok(controls) => controls,
		Err(err) => {
			log::warn!("MPRIS media controls unavailable: {err}");
			return;
		}
	};

	let handle = app.handle().clone();
	if let Err(err) = controls.attach(move |event| on_event(&handle, event)) {
		log::warn!("cannot attach MPRIS handler: {err}");
		return;
	}

	*SESSION.lock().unwrap_or_else(|e| e.into_inner()) = Some(Session {
		controls,
		shown: None,
	});
}

fn on_event(app: &AppHandle, event: MediaControlEvent) {
	match event {
		MediaControlEvent::Play => emit_media_control(app, "play", None),
		MediaControlEvent::Pause => emit_media_control(app, "pause", None),
		MediaControlEvent::Toggle => emit_media_control(app, "toggle", None),
		MediaControlEvent::Next => emit_media_control(app, "next", None),
		MediaControlEvent::Previous => emit_media_control(app, "previous", None),
		MediaControlEvent::Stop => emit_media_control(app, "stop", None),
		MediaControlEvent::SetPosition(pos) => {
			emit_media_control(app, "seek", Some(pos.0.as_secs_f64()));
		}
		_ => {}
	}
}

fn file_url(path: &str) -> String {
	let path = Path::new(path);
	let lossy = path.to_string_lossy();
	if lossy.starts_with('/') {
		format!("file://{lossy}")
	} else {
		format!("file:///{lossy}")
	}
}

fn update_inner(state: &MediaState) {
	let mut guard = SESSION.lock().unwrap_or_else(|e| e.into_inner());
	let Some(session) = guard.as_mut() else { return };

	match state.status.as_str() {
		"playing" | "paused" => {
			let progress = Some(MediaPosition(Duration::from_secs_f64(state.position.max(0.0))));
			let playback = if state.status == "playing" {
				MediaPlayback::Playing { progress }
			} else {
				MediaPlayback::Paused { progress }
			};
			if let Err(err) = session.controls.set_playback(playback) {
				log::warn!("cannot update MPRIS playback: {err}");
			}

			if session.shown != state.path {
				let cover = state
					.cover_path
					.as_deref()
					.filter(|path| Path::new(path).is_file())
					.map(file_url);
				let duration = (state.duration > 0.0).then(|| Duration::from_secs_f64(state.duration));
				let metadata = MediaMetadata {
					title: state.title.as_deref(),
					album: state.album.as_deref(),
					artist: state.artist.as_deref(),
					cover_url: cover.as_deref(),
					duration,
				};
				if let Err(err) = session.controls.set_metadata(metadata) {
					log::warn!("cannot update MPRIS metadata: {err}");
				}
				session.shown = state.path.clone();
			}
		}
		_ => {
			session.shown = None;
			if let Err(err) = session.controls.set_playback(MediaPlayback::Stopped) {
				log::warn!("cannot clear MPRIS playback: {err}");
			}
			let _ = session.controls.set_metadata(MediaMetadata {
				title: None,
				album: None,
				artist: None,
				cover_url: None,
				duration: None,
			});
		}
	}
}
