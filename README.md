<div align="center">
  <a href="https://github.com/prathmkhedkar63-oss/priva-browser">
    <img src="assets/github-banner.png" alt="PRIVA Browser" width="100%" />
  </a>

  <br />
  <br />

  [![Release](https://img.shields.io/badge/Release-v1.4.4-7C3AED?style=for-the-badge&logo=github)](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)
  [![License: MIT](https://img.shields.io/badge/License-MIT-A855F7?style=for-the-badge)](LICENSE)
  [![Windows x64](https://img.shields.io/badge/Windows-10%2F11%20x64-18181B?style=for-the-badge&logo=windows)](https://github.com/prathmkhedkar63-oss/priva-browser/releases)
  [![Android APK](https://img.shields.io/badge/Android-Signed%20APK-7C3AED?style=for-the-badge&logo=android)](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)
  [![CI](https://github.com/prathmkhedkar63-oss/priva-browser/actions/workflows/ci.yml/badge.svg)](https://github.com/prathmkhedkar63-oss/priva-browser/actions/workflows/ci.yml)

  <p>
    <strong>PRIVA</strong> is a clean, minimal, privacy-focused web browser for <strong>Windows</strong> and <strong>Android</strong> — built without browser ads, telemetry, or bloated clutter.
  </p>

  <p>
    <a href="https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest">Downloads</a> •
    <a href="#android-showcase">Android Showcase</a> •
    <a href="#desktop-showcase">Desktop Showcase</a> •
    <a href="#features">Features</a> •
    <a href="#shortcuts--gestures">Shortcuts</a> •
    <a href="#getting-started">Build</a> •
    <a href="#privacy--security">Privacy</a>
  </p>

  <br />

  <img src="assets/docs/priva-stats-animated.svg" alt="PRIVA v1.4.4 animated stats strip" width="100%" />
</div>

---

<p align="center">
  <img src="assets/github-privacy-pillars.png" alt="PRIVA Highlights" width="100%" />
</p>

---

## Android Showcase

<p align="center">
  <img src="assets/docs/android-bottom-omnibox.png" alt="PRIVA Android Bottom Omnibox" width="23%" />
  <img src="assets/docs/android-tab-grid.png" alt="PRIVA Android Tab Switcher Grid" width="23%" />
  <img src="assets/docs/android-shields-sheet.png" alt="PRIVA Android Shields Sheet" width="23%" />
  <img src="assets/docs/android-newtab-mobile.png" alt="PRIVA Android AMOLED New Tab" width="23%" />
</p>

<p align="center">
  <sub>Bottom Omnibox (default) • Searchable Tab Grid • Shields Control Sheet • AMOLED New Tab</sub>
</p>

---

## Desktop Showcase

<p align="center">
  <img src="assets/github-showcase.png" alt="PRIVA Desktop and Mobile Preview" width="100%" />
</p>

<table>
  <tr>
    <td width="50%">
      <img src="assets/docs/desktop-unified-chrome.png" alt="Unified Single-Strip Chrome" width="100%" />
      <p align="center"><sub>Unified single-strip tab bar &amp; window controls</sub></p>
    </td>
    <td width="50%">
      <img src="assets/docs/desktop-newtab-hub.png" alt="Editorial New Tab Hub" width="100%" />
      <p align="center"><sub>New Tab Hub with live Privacy Shield ring &amp; favicons</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/docs/desktop-split-view.png" alt="Desktop Workspace Concept" width="100%" />
</p>

---

## Features

- **Native Browsing Experience**: Real Chromium browsing (`WebContentsView`) on Desktop and a built-in native Android `WebView` with fullscreen HTML5 video support — links stay inside PRIVA instead of opening external browsers.
- **Network Ad, Tracker & Streaming Ad Blocking**: Request-level filtering supporting EasyList, EasyPrivacy, custom filter lists, 200+ built-in ad/tracker/popunder rules, streaming pre-roll/VAST/VPAID path blocking, cosmetic ad-slot hiding, `window.open` popunder protection, per-site shield toggles, and an allowlist — while keeping real video CDNs (`googlevideo.com`, `ytimg.com`, `ttvnw.net`, `vimeocdn.com`, `dmcdn.net`) allowlisted.
- **Modern UI & Themes**: Website favicons everywhere with initial-letter fallbacks, Google as default search engine with one-tap badge switcher (DuckDuckGo, Brave, Startpage, or Custom), Dark/Light/AMOLED/System themes, and live **Force Dark Sites** toggling.
- **Desktop Power Features**: Unified single-strip tab bar, vertical tabs layout, tab groups, live Privacy Shield ring on New Tab, Command Palette (`Ctrl+K`), Reader Mode, Find in Page (`Ctrl+F`), zoom controls, and session restore.
- **Android Mobile UX**: Thumb-friendly bottom omnibox (switchable to Top), proper edge-to-edge `WindowInsets` (status bar, cutout, bottom nav bar & keyboard resize), swipe left/right to switch tabs, swipe up for searchable tab grid, and permanently signed APK releases for seamless in-place updates.
- **Ephemeral Private Mode & Panic Wipe**: Separate isolated session, cache, and storage with no history or private download persistence, **Clean Tracking Links** (`utm_*`, `fbclid`, `gclid`), and one-tap **Panic Wipe**.
- **Privacy & Site Controls**: Third-party cookie blocking, referrer policy settings, WebRTC IP handling options, HTTPS preference, strict certificate validation, DoH (Cloudflare, Quad9, Mullvad, or custom), and permission prompts denied by default.
- **Built-in Video Player, Bookmarks & Downloads**: Custom HTML5 player (`priva://player`) with speed control (`0.25x`–`2x`), subtitles (`.vtt`/`.srt`), PiP, local SQLite bookmarks/history, Netscape HTML import/export, and download management.

---

## Shortcuts & Gestures

### Desktop
| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Open Command Palette |
| `Ctrl + T` / `Ctrl + W` | New tab / Close tab |
| `Ctrl + Shift + N` | New Private tab |
| `Ctrl + Shift + T` | Restore closed tab |
| `Ctrl + F` | Find in page |
| `Ctrl + =` / `-` / `0` | Zoom in / out / reset |
| `F11` | Toggle fullscreen |
| `Ctrl + P` | Print page |
| `Ctrl + Shift + Backspace` | Panic Wipe |

### Android
| Gesture | Action |
| --- | --- |
| Swipe **← / →** on bottom bar | Switch previous / next tab |
| Swipe **↑** on bottom bar | Open searchable tab switcher |
| Hardware **Back** button | Exit fullscreen video or go back |

---

## Downloads

Grab the latest builds from [**Releases**](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest):

| Platform | Asset | Notes |
| --- | --- | --- |
| Android (API 26+) | `PRIVA-v1.4.4-android-release.apk` ([latest](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)) | Signed, R8-minified release APK (~1.3 MB) — updates in-place |
| Windows 10/11 (x64) | `PRIVA-1.0.0-win.zip` ([v1.0.0](https://github.com/prathmkhedkar63-oss/priva-browser/releases/tag/v1.0.0)) | Portable desktop build |

> Upgrading from an old `v1.0.0`–`v1.4.0` debug APK to `v1.4.1+` requires a one-time uninstall due to the switch to the permanent release signing key. All updates from `v1.4.1` onward install right over the previous version.

---

## Getting Started

### Desktop (Windows)
```bash
npm install
npm start
```

### Build & Tests
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

### Android APK
Requires JDK 21 and the Android SDK:
```bash
npm run build:apk
```

---

## Privacy & Security

PRIVA aims to keep your browsing clean and local without collecting telemetry or tracking usage. For details and honest boundaries of what browser-level controls can and cannot protect against, see [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

---

## Contributing

Bug reports, suggestions, and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE).
