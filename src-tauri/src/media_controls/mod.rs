//! System media controls (media keys, lock-screen / desktop now-playing).
//!
//! # Contract
//!
//! - The frontend reports what plays with `set_media_state`.
//! - A press is sent as a `media-control` event
//!   (`{ "action": "play" | "pause" | "next" | "previous" | "stop" | "seek", "position"?: seconds }`).
//!
//! # Adding another OS
//!
//! Implement [`MediaBackend`] in a new module (see `windows_smtc` / `linux_mpris`),
//! then register it under the matching `cfg` in [`active`]. Keep the frontend
//! and this command surface unchanged.
//!
//! WebView2 would register its own session for `<audio>` and steal media keys:
//! `tauri.conf.json` turns that off (`HardwareMediaKeyHandling`).

use serde::{Deserialize, Serialize};
use tauri::{App, AppHandle, Emitter};

#[cfg(target_os = "linux")]
mod linux_mpris;
#[cfg(windows)]
mod windows_smtc;

/// What plays, as the frontend reports it.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
	/// "playing", "paused", or "none" (nothing loaded: the controls hide).
	pub status: String,
	/// The track's file, to tell a new track from a status change.
	pub path: Option<String>,
	pub title: Option<String>,
	pub artist: Option<String>,
	pub album: Option<String>,
	pub album_artist: Option<String>,
	pub cover_path: Option<String>,
	/// Seconds.
	pub duration: f64,
	pub position: f64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaControl {
	pub action: &'static str,
	#[serde(skip_serializing_if = "Option::is_none")]
	pub position: Option<f64>,
}

/// OS-specific media session. One implementation is compiled in via [`active`].
pub trait MediaBackend {
	fn install(app: &App);
	fn update(state: &MediaState);
}

/// Emit a `media-control` event to the frontend (backends + tray share this shape).
pub fn emit_media_control(app: &AppHandle, action: &'static str, position: Option<f64>) {
	let _ = app.emit("media-control", MediaControl { action, position });
}

mod active {
	#[cfg(windows)]
	pub use super::windows_smtc::WindowsSmtc as Backend;

	#[cfg(target_os = "linux")]
	pub use super::linux_mpris::LinuxMpris as Backend;

	#[cfg(not(any(windows, target_os = "linux")))]
	pub struct Backend;

	#[cfg(not(any(windows, target_os = "linux")))]
	impl super::MediaBackend for Backend {
		fn install(_app: &tauri::App) {}
		fn update(_state: &super::MediaState) {}
	}
}

#[tauri::command]
pub async fn set_media_state(state: MediaState) {
	active::Backend::update(&state);
}

/// Connect the main window to the system's media controls.
pub fn install(app: &App) {
	active::Backend::install(app);
}
