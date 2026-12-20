<div align="center">
  <a href="https://github.com/prathmkhedkar63-oss/priva-browser">
    <img src="assets/github-banner.png" alt="PRIVA Browser" width="100%" />
  </a>

  <br />
  <br />

  [![License: MIT](https://img.shields.io/badge/License-MIT-7C3AED?style=for-the-badge)](LICENSE)
  [![Windows x64](https://img.shields.io/badge/Windows-10%2F11%20x64-A855F7?style=for-the-badge&logo=windows)](https://github.com/prathmkhedkar63-oss/priva-browser/releases)
  [![Android APK](https://img.shields.io/badge/Android-APK-7C3AED?style=for-the-badge&logo=android)](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)

  <p>
    <strong>PRIVA</strong> is a clean, minimal, privacy-focused web browser for <strong>Windows</strong> and <strong>Android</strong> — built without browser ads, telemetry, or bloated clutter.
  </p>

  <p>
    <a href="https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest">Downloads</a> •
    <a href="#features">Features</a> •
    <a href="#getting-started">Getting Started</a> •
    <a href="#privacy--security">Privacy &amp; Security</a>
  </p>
</div>

---

<p align="center">
  <img src="assets/github-privacy-pillars.png" alt="PRIVA Highlights" width="100%" />
</p>

<p align="center">
  <img src="assets/github-showcase.png" alt="PRIVA Desktop and Mobile Preview" width="100%" />
</p>

---

## Features

- **Native Browsing Experience**: Real Chromium browsing on Desktop and a built-in native WebView on Android with fullscreen HTML5 video support (pages stay inside PRIVA instead of jumping to another browser).
- **Network Ad, Tracker & Streaming Ad Blocking**: Request-level filtering supporting EasyList, EasyPrivacy, custom filter lists, streaming pre-roll/VAST/popunder blocking, cosmetic ad-slot hiding, per-site shield toggles, and an allowlist — while keeping real video CDNs allowlisted.
- **Modern UI & Themes**: Website favicons everywhere, Google default search engine with one-tap badge switcher (DuckDuckGo, Brave, Startpage, or Custom), Dark/Light/AMOLED/System themes, and Force Dark Sites.
- **Desktop Power Features**: Unified single-strip tab bar, vertical tabs layout, tab groups, live Privacy Shield ring on New Tab, Command Palette (`Ctrl+K`), Reader Mode, Find in Page (`Ctrl+F`), Zoom memory, and session restore.
- **Android Mobile UX**: Thumb-friendly bottom omnibox (switchable to Top) with keyboard auto-resize, swipe left/right to switch tabs, swipe up for a searchable/filterable tab grid, and in-place release-signed APK updates.
- **Ephemeral Private Mode & Panic Wipe**: Isolated session, cache, and storage with no history or private download persistence, Clean Tracking Links (`utm_*`, `fbclid`, `gclid`), and one-tap Panic Wipe (`Ctrl+Shift+Backspace`).
- **Privacy & Site Controls**: Third-party cookie blocking, referrer policy settings, WebRTC IP handling options, HTTPS preference, strict certificate validation, DoH (Cloudflare, Quad9, Mullvad, or custom), and permission prompts denied by default.
- **Built-in Video Player, Bookmarks & Downloads**: Custom HTML5 player (`priva://player`) with speed control (`0.25x`–`2x`), subtitles (`.vtt`/`.srt`), PiP, local SQLite bookmarks/history, Netscape HTML import/export, and download management.

---

## Downloads

Grab the latest builds from [**Releases**](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest):

| Platform | Asset |
| --- | --- |
| Android (API 26+) | `PRIVA-v1.4.4-android-release.apk` ([latest](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)) — signed release APK (supports in-place updates) |
| Windows 10/11 (x64) | `PRIVA-1.0.0-win.zip` ([v1.0.0](https://github.com/prathmkhedkar63-oss/priva-browser/releases/tag/v1.0.0)) |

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
