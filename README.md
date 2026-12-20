<div align="center">
  <a href="https://github.com/prathmkhedkar63-oss/priva-browser">
    <img src="assets/gifs/priva-hero.gif" alt="PRIVA Browser" width="100%" />
  </a>

  <br />
  <br />

  [![Latest Release](https://img.shields.io/github/v/release/prathmkhedkar63-oss/priva-browser?color=7C3AED&label=Release&style=flat-square)](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)
  [![License](https://img.shields.io/badge/License-MIT-A855F7?style=flat-square)](LICENSE)
  [![Windows](https://img.shields.io/badge/Windows-10%2F11%20x64-18181B?style=flat-square&logo=windows&logoColor=white)](https://github.com/prathmkhedkar63-oss/priva-browser/releases/tag/v1.0.0)
  [![Android](https://img.shields.io/badge/Android-Signed%20APK-18181B?style=flat-square&logo=android&logoColor=A855F7)](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest)
  [![CI](https://github.com/prathmkhedkar63-oss/priva-browser/actions/workflows/ci.yml/badge.svg)](https://github.com/prathmkhedkar63-oss/priva-browser/actions/workflows/ci.yml)

  <p>
    <a href="https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest">Download</a> ·
    <a href="#features">Features</a> ·
    <a href="#shortcuts">Shortcuts</a> ·
    <a href="#build">Build</a> ·
    <a href="#privacy">Privacy</a>
  </p>
</div>

<br />

<p align="center">
  <img src="assets/gifs/priva-shields.gif" alt="PRIVA Shields Animated Demo" width="100%" />
</p>

<p align="center">
  <img src="assets/gifs/priva-platforms.gif" alt="PRIVA Cross-Platform Architecture" width="100%" />
</p>

<p align="center">
  <img src="assets/github-showcase.png" alt="PRIVA Desktop and Android Preview" width="100%" />
</p>

<br />

## Features

- **Real native browsing** — Chromium `WebContentsView` on Windows and an embedded Android `WebView` with fullscreen HTML5 video (links stay inside PRIVA).
- **Ad, tracker & streaming pre-roll blocking** — Request-level filtering with EasyList, EasyPrivacy, custom lists, 200+ built-in ad/popunder rules, mutation-aware cosmetic cleanup, matched-rule diagnostics, per-site toggles, and allowlisted video CDNs.
- **Clean, minimal UI** — Website favicons everywhere, Google default search with one-tap engine switcher (DuckDuckGo, Brave, Startpage, Custom), Dark / AMOLED / Light themes, and live Force Dark Sites.
- **Desktop essentials** — Unified single-strip tab bar, vertical tabs, tab groups, Command Palette (`Ctrl+K`), Reader Mode, Find in Page (`Ctrl+F`), zoom controls, and session restore.
- **Android essentials** — Bottom omnibox with proper `WindowInsets` for status bar, cutout, bottom navigation bar, home indicator & keyboard, swipe tab gestures, searchable tab grid, and in-place signed APK updates.
- **Private Mode & quick wipe** — Isolated ephemeral session, tracking-parameter cleaning (`utm_*`, `fbclid`, `gclid`), and Panic Wipe (`Ctrl+Shift+Backspace`).
- **Built-in tools** — Custom HTML5 video player (`priva://player`) with speed (`0.25x`–`2x`), subtitles & PiP, local SQLite bookmarks/history, and downloads manager.

## Downloads

| Platform | File | Notes |
| --- | --- | --- |
| Android (API 26+) | [PRIVA-v1.4.6-android-release.apk](https://github.com/prathmkhedkar63-oss/priva-browser/releases/latest) | Signed, minified release APK (~1.3 MB) — updates in-place |
| Windows 10/11 x64 | [PRIVA-1.0.0-win.zip](https://github.com/prathmkhedkar63-oss/priva-browser/releases/tag/v1.0.0) | Portable desktop build |

> If you are coming from an older `v1.0.0`–`v1.4.0` debug APK, uninstall it once before installing `v1.4.1+`. Every release after that updates in-place.

## Shortcuts

| Shortcut / Gesture | Action |
| --- | --- |
| `Ctrl + K` | Command Palette |
| `Ctrl + T` / `Ctrl + W` | New / close tab |
| `Ctrl + Shift + N` | Private tab |
| `Ctrl + Shift + T` | Restore closed tab |
| `Ctrl + F` | Find in page |
| `Ctrl + Shift + Backspace` | Panic Wipe |
| Android swipe `← / →` on bottom bar | Switch tabs |
| Android swipe `↑` on bottom bar | Open tab grid |

## Build

```bash
# Desktop
npm install
npm start

# Checks & tests
npm run typecheck
npm run lint
npm test
npm run build

# Android APK (requires JDK 21 & Android SDK)
npm run build:apk
```

## Privacy

PRIVA has no telemetry, no browser ads, and no cloud sync. See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md) for what browser-level protections cover and their real-world limits.

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT © [prathmkhedkar63-oss](https://github.com/prathmkhedkar63-oss)
