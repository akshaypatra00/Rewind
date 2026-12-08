<div align="center">
  <img src="resources/icon.png" alt="Rewind Logo" width="96" height="96" />
  <h1>Rewind Media Player</h1>
  <p><strong>A fast, offline-first Windows media player with VLC-grade playback and MX Player-style automatic resume memory.</strong></p>

  <p>
    <img alt="Platform" src="https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011%20(x64)-blue" />
    <img alt="Runtime" src="https://img.shields.io/badge/Built%20with-Electron%20%2B%20React%20%2B%20TypeScript-6366f1" />
    <img alt="Engine" src="https://img.shields.io/badge/Engine-Native%20mpv%20%2B%20SQLite-10b981" />
  </p>
</div>

---

## What is Rewind?

**Rewind** is a standalone, offline desktop media player for Windows 10 and Windows 11. It combines the format support and power controls of **VLC Media Player** with the effortless, automatic playback memory of **MX Player**—wrapped in a clean, distraction-free dark desktop interface.

No account, no internet connection, and no background cloud syncing required. Everything—your library, thumbnails, watch history, playlists, and exact playback timestamps—is stored locally on your PC.

---

## What Makes Rewind Unique?

- **MX Player-Style Automatic Playback Memory:** Close a movie halfway through, shut down your PC, and reopen it days later—Rewind automatically picks up from the exact second you left off, with a one-click **Start Over** option.
- **Smart File Fingerprinting (Rename & Move Safe):** Moved a movie to another folder or renamed the file? Rewind hashes key file chunks in the background so it still recognizes your file and restores your saved progress.
- **Crash-Safe SQLite Persistence:** Progress is saved in the main process every 5 seconds, on pause, after seeking, on file switch, and during app shutdown using atomic SQLite transactions.
- **95% Completion Tracking:** Videos are automatically marked as watched at 95% (configurable in Settings), moved out of *Continue Watching*, and preserved in your *Watch History* so you can restart them anytime.
- **True Native Video Rendering:** Powered by a bundled `mpv` engine embedded directly inside a hardware-accelerated Win32 child surface—never a sluggish browser `<video>` tag.

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/settings.png" alt="Rewind Settings and Shortcuts" width="820" />
</p>

---

## Features

### Playback & VLC-Grade Controls
- **Full Format Support:**
  - **Video:** MP4, MKV, AVI, MOV, WMV, FLV, WebM, MPEG, MPG
  - **Audio:** MP3, WAV, FLAC, AAC, OGG
  - **Subtitles:** Embedded tracks + external `.srt`, `.ass`, `.ssa`, `.vtt`, `.sub`
- **Effects, Geometry & Sync:** Aspect ratio presets (`Auto`, `16:9`, `4:3`, `21:9`, `1:1`), `90°` rotation, zoom, real-time Brightness/Contrast/Saturation/Gamma equalizer, and Audio/Subtitle delay sync (`±10s`).
- **Power Playback:** A-B Loop (`A↔B`), Repeat (`Off` / `One` / `All`), Shuffle, Frame-by-frame stepping (`,` / `.`), `0.25x`–`3x` speed, Volume boost up to `150%`, Screenshot capture (saved to `Pictures\Rewind Screenshots`), and **Always on Top**.
- **Media Information (`Ctrl+I`):** View container format, resolution, FPS, video/audio codecs, and bitrates.

### Library, History & Playlists
- **Home Dashboard:** *Continue Watching* cards with progress bars, *Recently Played*, *Recently Added*, **Resume Last Session**, and **Quick Open File**.
- **Video & Audio Libraries:** Grid and List views, auto-generated video thumbnails, instant search, sorting, filtering (`All`, `In Progress`, `Completed`, `Unwatched`), and recursive folder import.
- **Watch History:** Tracks last watched time, watch duration, and current progress with one-click reopen or restart.
- **Playlists:** Create playlists, add/remove items, reorder tracks, and play entire queues with auto-advance.

### Windows 10 / 11 Integration
- **Open With & Double-Click Support:** Registered in Windows Explorer's **Open with** menu for all supported video and audio formats.
- **Drag-and-Drop:** Drop files directly onto the home screen, library, or active player.
- **Standalone Installer & Portable Build:** Available as `Rewind-Setup-x64.exe` (NSIS installer with Start Menu & Desktop shortcuts; preserves user data on uninstall) and `Rewind-Portable-x64.exe`.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Space` | Play / Pause |
| `Left` / `Right` | Seek `-5s` / `+5s` |
| `Shift + Left` / `Right` | Fine seek `-1s` / `+1s` |
| `Up` / `Down` | Volume `+5%` / `-5%` |
| `M` | Mute / Unmute |
| `F` | Toggle Fullscreen |
| `[` / `]` | Decrease / Increase playback speed |
| `,` / `.` | Previous / Next frame |
| `C` | Cycle subtitle track |
| `A` | Cycle audio track |
| `S` | Capture screenshot |
| `N` / `P` | Next / Previous in playlist |
| `Ctrl + I` | Toggle Media Information |

---

## Download & Install (For Users)

1. Go to the **Releases** page on GitHub.
2. Download **`Rewind-Setup-x64.exe`** (recommended) or **`Rewind-Portable-x64.exe`**.
3. Run the installer and follow the setup wizard.
   > *Note: If Windows SmartScreen appears on first launch, click **More info → Run anyway**.*

---

## Development Setup (For Developers)

### Prerequisites
- Windows 10 / 11 (x64)
- Node.js 22+ (uses built-in `node:sqlite`)
- Place `mpv.exe` (and `d3dcompiler_43.dll` if needed) in `resources/bin/`

### Commands

```powershell
# Install dependencies
npm install

# Run in development mode
npm run dev

# Typecheck & build production bundles
npm run build

# Run unit & integration tests
npx vitest run

# Launch built Electron app
npm start

# Build Windows NSIS installer & Portable executable
npm run dist:win
```

### Architecture

```text
rewind/
├── electron/
│   ├── main/            # App lifecycle, IPC handlers, playback & library services
│   ├── preload/         # Context-isolated window.rewind bridge
│   └── database/        # node:sqlite connection, migrations & repositories
├── native/
│   └── playback-engine/ # PlaybackEngine interface, mpv IPC client & Win32 HWND host
├── shared/              # Zod IPC contracts, channel constants & shared types
├── src/                 # React + TypeScript + Tailwind + Zustand UI
├── resources/           # App icon & bundled mpv runtime binaries
└── tests/               # Vitest unit & integration tests
```

---

## License

MIT
