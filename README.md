<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/logo-white-en.svg">
    <img alt="Aivys Player" src="src/assets/logo-black-en.svg" width="350">
  </picture>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ru.md">Русский</a>
</p>

**Aivys** is a cross-platform offline music player built with **Rust** and **Tauri 2**. It stays independent of cloud services and focuses on a fast local library: scanning, playback, tags, playlists, and statistics — with library data kept next to your music in a portable `.aivys/` folder.

## Library data & sync-friendly format

Aivys does **not** ship its own sync network. Instead, user data (play counts, listening time, favorites, tags, playlists, …) lives in **`.aivys/`** beside the music files, in a layout meant to be copied by tools you already use — [Syncthing](https://syncthing.net/), a shared folder, NAS, and so on.

The format is **file-first** and documented in [`docs/aivys-format.md`](docs/aivys-format.md): per-device append-only event journals, per-entity playlist/tag files, and built-in handling of **Syncthing conflict copies** so concurrent use across devices does not silently corrupt the library. SQLite on each device is a rebuildable **index/cache**, not the source of truth.

## Tech stack

* **Backend:** [Rust](https://www.rust-lang.org/) — file scanning, metadata, and the `.aivys/` store.
* **Frontend:** [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/).
* **Shell:** [Vite](https://vitejs.dev/) & [Tauri 2](https://v2.tauri.app/).
* **Index:** [SQLite](https://www.sqlite.org/) — local search and derived state from the journals.

## Platform support

| Platform | Status | Notes |
| :--- | :--- | :--- |
| **Android** | In development | Tested on Samsung A55 |
| **Windows** | In development | Windows 11 |
| **Linux** | Experimental | Primary target: **Kubuntu** (`.deb`; AppImage as fallback). Other distros: build from source / PRs welcome. |
| **macOS** | Planned | — |

## Project status

Aivys is **experimental**. Current focus:

- Solid offline library UX on desktop and Android.
- A durable, sync-friendly on-disk format for multi-device libraries.
- Performance of large folder scans (especially on Android).
- Everyday listening on Kubuntu (WebKitGTK codecs, MPRIS, tray).

## Development setup

### Prerequisites

* **Rust:** [rustup](https://rustup.rs/) (stable).
* **Node.js:** v18 or newer.
* **Android Studio** (for Android builds):
    * SDK Platform API 34 or 35.
    * SDK Build-Tools, NDK (side by side), and CMake.
* **Environment:**
    * `ANDROID_HOME` → Android SDK.
    * `NDK_HOME` → NDK version (e.g. `...\ndk\26.x.x`).

#### Kubuntu / Ubuntu (desktop)

Build and runtime packages (Kubuntu 22.04+):

```bash
sudo apt-get update
sudo apt-get install -y \
  build-essential curl wget file libssl-dev \
  libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev librsvg2-dev patchelf \
  libfuse2
```

Playback uses the WebView’s `<audio>` (WebKitGTK). Install GStreamer plugins so common library formats decode:

```bash
sudo apt-get install -y \
  gstreamer1.0-plugins-base \
  gstreamer1.0-plugins-good \
  gstreamer1.0-plugins-bad \
  gstreamer1.0-plugins-ugly \
  gstreamer1.0-libav
```

Smoke-check after `npm run tauri dev`: open a real `.aivys/` library and play **flac**, **mp3**, **m4a/aac**, **ogg/opus**, **wav**. If a format is silent, fix GStreamer packages before chasing app bugs. Media keys / Plasma now-playing go through MPRIS (`src-tauri/src/media_controls/`). Tray + close-to-tray should work on Plasma; if the icon is missing, check StatusNotifier / AppIndicator.

### Initial setup

```bash
git clone https://github.com/cestxde/Aivys.git
cd Aivys

npm install

# Android project files (once after cloning, if you build for Android)
npm run tauri android init
```

### Running

**Windows**

```powershell
npm run tauri dev
```

**Linux (Kubuntu)**

```bash
npm run tauri dev
# package locally: npm run tauri build   # produces .deb and AppImage
```

**Android** — device on USB with debugging enabled:

```bash
npm run tauri android dev
```

> If you have several network adapters (VPN, Radmin, VM bridges), give the primary Wi‑Fi/Ethernet the highest priority (lowest metric) so the Android dev connection reaches the machine.

### Media backends (contributors)

Desktop media keys use a small pluggable API in [`src-tauri/src/media_controls/`](src-tauri/src/media_controls/mod.rs): implement `MediaBackend`, add a module (see `windows_smtc.rs` / `linux_mpris.rs`), and register it under `cfg` in `active`. The frontend only calls `set_media_state` and listens for `media-control`.

Release process: [`docs/releasing.md`](docs/releasing.md).

## License & trademark

Licensed under the **MIT License** — see [LICENSE](LICENSE).

The "Aivys Player" name, logos, and related graphics are subject to [BRANDING.md](BRANDING.md).
