<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/logo-white-ru.svg">
    <img alt="Aivys Player" src="src/assets/logo-black-ru.svg" width="350">
  </picture>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Русский</strong>
</p>

**Aivys** — кроссплатформенный офлайн-плеер на **Rust** и **Tauri 2**. Без облачных сервисов: локальная библиотека, сканирование, воспроизведение, теги, плейлисты и статистика. Данные библиотеки лежат рядом с музыкой в переносимой папке **`.aivys/`**.

## Данные библиотеки и удобство синхронизации

Aivys **не** делает свою сеть синхронизации. Пользовательские данные (прослушивания, минуты, избранное, теги, плейлисты и т.д.) хранятся в **`.aivys/`** рядом с файлами — в формате, который удобно копировать уже привычными средствами: [Syncthing](https://syncthing.net/), общая папка, NAS и т.п.

Формат **файловый**, описан в [`docs/aivys-format.md`](docs/aivys-format.md): журналы событий по устройствам, отдельные файлы плейлистов и тегов, плюс разбор **conflict-копий Syncthing**, чтобы одновременная работа с разных устройств не молча портила библиотеку. SQLite на каждом устройстве — пересобираемый **индекс/кэш**, а не источник истины.

## Стек

* **Бэкенд:** [Rust](https://www.rust-lang.org/) — сканирование, метаданные, хранилище `.aivys/`.
* **Фронтенд:** [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/).
* **Оболочка:** [Vite](https://vitejs.dev/) и [Tauri 2](https://v2.tauri.app/).
* **Индекс:** [SQLite](https://www.sqlite.org/) — поиск и производное состояние из журналов.

## Платформы

| Платформа | Статус | Заметки |
| :--- | :--- | :--- |
| **Android** | В разработке | Проверялся на Samsung A55 |
| **Windows** | В разработке | Windows 11 |
| **Linux** | Экспериментально | Основная цель: **Kubuntu** (`.deb`; AppImage запасной). Другие дистры — сборка из исходников / PR. |
| **macOS** | В планах | — |

## Статус проекта

Проект **экспериментальный**. Сейчас в фокусе:

- нормальный офлайн-UX библиотеки на ПК и Android;
- устойчивый файловый формат, удобный для библиотек на нескольких устройствах;
- скорость сканирования больших папок (особенно на Android);
- повседневное прослушивание на Kubuntu (кодеки WebKitGTK, MPRIS, трей).

## Разработка

### Что нужно

* **Rust:** [rustup](https://rustup.rs/) (stable).
* **Node.js:** v18 или новее.
* **Android Studio** (для сборок под Android):
    * SDK Platform API 34 или 35;
    * SDK Build-Tools, NDK (side by side), CMake.
* **Переменные окружения:**
    * `ANDROID_HOME` → Android SDK;
    * `NDK_HOME` → версия NDK (например `...\ndk\26.x.x`).

#### Kubuntu / Ubuntu (десктоп)

Пакеты для сборки и запуска (Kubuntu 22.04+):

```bash
sudo apt-get update
sudo apt-get install -y \
  build-essential curl wget file libssl-dev \
  libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev librsvg2-dev patchelf \
  libfuse2
```

Воспроизведение идёт через `<audio>` в WebKitGTK. Поставьте плагины GStreamer, чтобы декодировались обычные форматы библиотеки:

```bash
sudo apt-get install -y \
  gstreamer1.0-plugins-base \
  gstreamer1.0-plugins-good \
  gstreamer1.0-plugins-bad \
  gstreamer1.0-plugins-ugly \
  gstreamer1.0-libav
```

После `npm run tauri dev` откройте реальную библиотеку `.aivys/` и проверьте **flac**, **mp3**, **m4a/aac**, **ogg/opus**, **wav**. Если формат молчит — сначала пакеты GStreamer, не баг приложения. Медиаклавиши / now-playing Plasma — через MPRIS (`src-tauri/src/media_controls/`). Трей и close-to-tray на Plasma должны работать; нет иконки — проверьте StatusNotifier / AppIndicator.

### Первый запуск

```bash
git clone https://github.com/cestxde/Aivys.git
cd Aivys

npm install

# Файлы Android-проекта (один раз после клона, если собираете под Android)
npm run tauri android init
```

### Запуск

**Windows**

```powershell
npm run tauri dev
```

**Linux (Kubuntu)**

```bash
npm run tauri dev
# локальный пакет: npm run tauri build   # .deb и AppImage
```

**Android** — устройство по USB с отладкой:

```bash
npm run tauri android dev
```

> Если много сетевых адаптеров (VPN, Radmin, мосты ВМ), у основного Wi‑Fi/Ethernet должен быть наивысший приоритет (наименьшая метрика), иначе Android-dev может не достучаться до ПК.

### Media backends (для контрибьюторов)

Медиаклавиши на десктопе — небольшой подключаемый API в [`src-tauri/src/media_controls/`](src-tauri/src/media_controls/mod.rs): реализуйте `MediaBackend`, добавьте модуль (см. `windows_smtc.rs` / `linux_mpris.rs`) и зарегистрируйте его под `cfg` в `active`. Фронтенд только вызывает `set_media_state` и слушает `media-control`.

Релизы: [`docs/releasing.md`](docs/releasing.md).

## Лицензия и бренд

Лицензия **MIT** — см. [LICENSE](LICENSE).

Имя «Aivys Player», логотипы и связанные материалы — по правилам [BRANDING.md](BRANDING.md).
