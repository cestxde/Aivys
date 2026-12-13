//! Windows System Media Transport Controls backend.

use super::{emit_media_control, MediaBackend, MediaState};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{App, AppHandle, Manager};
use windows::core::{factory, HSTRING};
use windows::Foundation::{TimeSpan, TypedEventHandler};
use windows::Media::{
	MediaPlaybackStatus, MediaPlaybackType, PlaybackPositionChangeRequestedEventArgs, SystemMediaTransportControls,
	SystemMediaTransportControlsButton, SystemMediaTransportControlsButtonPressedEventArgs,
	SystemMediaTransportControlsTimelineProperties,
};
use windows::Storage::StorageFile;
use windows::Storage::Streams::RandomAccessStreamReference;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::WinRT::ISystemMediaTransportControlsInterop;

pub struct WindowsSmtc;

impl MediaBackend for WindowsSmtc {
	fn install(app: &App) {
		install_inner(app);
	}

	fn update(state: &MediaState) {
		update_inner(state);
	}
}

struct Controls {
	smtc: SystemMediaTransportControls,
	/// The track shown, so a status change does not redo the cover.
	shown: Option<String>,
}

static CONTROLS: Mutex<Option<Controls>> = Mutex::new(None);

/// The app's icon as a file, the picture of a track without a cover: an
/// open flyout keeps showing the previous cover when the picture is just
/// removed.
static PLACEHOLDER: OnceLock<PathBuf> = OnceLock::new();
const PLACEHOLDER_IMAGE: &[u8] = include_bytes!("../../icons/128x128@2x.png");

fn install_inner(app: &App) {
	let Some(window) = app.get_webview_window("main") else { return };
	let Ok(handle) = window.hwnd() else { return };
	if let Ok(dir) = app.path().app_data_dir() {
		let path = dir.join("covers").join("aivys-placeholder.png");
		let written = std::fs::create_dir_all(dir.join("covers")).and_then(|_| std::fs::write(&path, PLACEHOLDER_IMAGE));
		if written.is_ok() {
			let _ = PLACEHOLDER.set(path);
		}
	}
	match connect(HWND(handle.0), app.handle().clone()) {
		Ok(smtc) => *CONTROLS.lock().unwrap_or_else(|e| e.into_inner()) = Some(Controls { smtc, shown: None }),
		Err(err) => log::warn!("system media controls unavailable: {err}"),
	}
}

fn connect(hwnd: HWND, app: AppHandle) -> windows::core::Result<SystemMediaTransportControls> {
	let interop = factory::<SystemMediaTransportControls, ISystemMediaTransportControlsInterop>()?;
	let smtc: SystemMediaTransportControls = unsafe { interop.GetForWindow(hwnd)? };
	smtc.SetIsPlayEnabled(true)?;
	smtc.SetIsPauseEnabled(true)?;
	smtc.SetIsStopEnabled(true)?;
	smtc.SetIsNextEnabled(true)?;
	smtc.SetIsPreviousEnabled(true)?;
	// Hidden until something is loaded.
	smtc.SetIsEnabled(false)?;

	let pressed = app.clone();
	smtc.ButtonPressed(&TypedEventHandler::<SystemMediaTransportControls, SystemMediaTransportControlsButtonPressedEventArgs>::new(
		move |_, args| {
			let Some(args) = args.as_ref() else { return Ok(()) };
			let action = match args.Button()? {
				SystemMediaTransportControlsButton::Play => "play",
				SystemMediaTransportControlsButton::Pause => "pause",
				SystemMediaTransportControlsButton::Stop => "stop",
				SystemMediaTransportControlsButton::Next => "next",
				SystemMediaTransportControlsButton::Previous => "previous",
				_ => return Ok(()),
			};
			emit_media_control(&pressed, action, None);
			Ok(())
		},
	))?;
	smtc.PlaybackPositionChangeRequested(&TypedEventHandler::<SystemMediaTransportControls, PlaybackPositionChangeRequestedEventArgs>::new(
		move |_, args| {
			let Some(args) = args.as_ref() else { return Ok(()) };
			// In 100 ns units.
			let position = args.RequestedPlaybackPosition()?.Duration as f64 / 10_000_000.0;
			emit_media_control(&app, "seek", Some(position));
			Ok(())
		},
	))?;
	Ok(smtc)
}

fn span(seconds: f64) -> TimeSpan {
	TimeSpan::from(Duration::from_secs_f64(seconds.max(0.0)))
}

fn text(value: &Option<String>) -> HSTRING {
	HSTRING::from(value.as_deref().unwrap_or(""))
}

fn update_inner(state: &MediaState) {
	let mut guard = CONTROLS.lock().unwrap_or_else(|e| e.into_inner());
	let Some(controls) = guard.as_mut() else { return };
	if let Err(err) = apply(controls, state) {
		log::warn!("cannot update the system media controls: {err}");
	}
}

fn apply(controls: &mut Controls, state: &MediaState) -> windows::core::Result<()> {
	let smtc = &controls.smtc;
	let status = match state.status.as_str() {
		"playing" => MediaPlaybackStatus::Playing,
		"paused" => MediaPlaybackStatus::Paused,
		_ => {
			controls.shown = None;
			smtc.SetPlaybackStatus(MediaPlaybackStatus::Closed)?;
			smtc.DisplayUpdater()?.ClearAll()?;
			return smtc.SetIsEnabled(false);
		}
	};
	smtc.SetIsEnabled(true)?;
	smtc.SetPlaybackStatus(status)?;

	if controls.shown != state.path {
		let display = smtc.DisplayUpdater()?;
		display.ClearAll()?;
		display.SetType(MediaPlaybackType::Music)?;
		let music = display.MusicProperties()?;
		music.SetTitle(&text(&state.title))?;
		music.SetArtist(&text(&state.artist))?;
		music.SetAlbumTitle(&text(&state.album))?;
		music.SetAlbumArtist(&text(&state.album_artist))?;
		// Without a (readable) cover, the app's icon; only failing that, none.
		// Set either way: `ClearAll` keeps the previous track's picture.
		let picture = |path: &str| {
			StorageFile::GetFileFromPathAsync(&HSTRING::from(path))
				.and_then(|operation| operation.join())
				.and_then(|file| RandomAccessStreamReference::CreateFromFile(&file))
				.ok()
		};
		let thumbnail = state
			.cover_path
			.as_deref()
			.and_then(picture)
			.or_else(|| PLACEHOLDER.get().and_then(|path| picture(&path.to_string_lossy())));
		display.SetThumbnail(thumbnail.as_ref())?;
		display.Update()?;
		controls.shown = state.path.clone();
	}

	// The flyout's seek bar.
	let timeline = SystemMediaTransportControlsTimelineProperties::new()?;
	timeline.SetStartTime(span(0.0))?;
	timeline.SetMinSeekTime(span(0.0))?;
	timeline.SetEndTime(span(state.duration))?;
	timeline.SetMaxSeekTime(span(state.duration))?;
	timeline.SetPosition(span(state.position.min(state.duration)))?;
	smtc.UpdateTimelineProperties(&timeline)
}
