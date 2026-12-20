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

- **Native Browsing Experience**: Real Chromium browsing on Desktop and a built-in native WebView on Android (pages stay inside PRIVA instead of jumping to another browser).
- **Network Ad & Tracker Blocking**: Request-level filtering supporting EasyList, EasyPrivacy, custom filter lists, per-site shield toggles, and an allowlist.
- **Ephemeral Private Mode**: Separate isolated session, cache, and storage with no history or private download persistence.
- **Privacy Controls**: Third-party cookie blocking, referrer policy settings, WebRTC IP handling options, HTTPS preference, strict certificate validation, and DNS-over-HTTPS (Cloudflare, Quad9, Mullvad, or custom).
- **Site Permissions**: Camera, microphone, location, notifications, clipboard, and popup prompts denied by default until approved once or per site.
- **Built-in Video Player**: Custom HTML5 player (`priva://player`) supporting local files, speed control (`0.25x`–`2x`), subtitles (`.vtt`/`.srt`), Picture-in-Picture, and playback resume.
- **Bookmarks, History & Downloads**: Local SQLite storage on desktop, Netscape HTML bookmark import/export, time-range history clearing, and pause/resume download controls.
- **Custom Themes**: Dark, Light, and System themes with configurable purple/custom accent colors.

---

## Downloads

Grab the latest builds from [**Releases**](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest):

| Platform | Asset |
| --- | --- |
| Android (API 26+) | `PRIVA-v1.3.1-android-debug.apk` ([latest](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)) |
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
