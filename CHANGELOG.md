# Changelog

## 1.3.1
- UI: Cleaned up global hover/focus CSS noise, added Command Palette (Ctrl+K), bottom Status Bar, and fixed WebContentsView popover/FindBar clipping.
- UI: Fixed stale Reader Mode state across tab switches and prevented double-sidebar clutter with Vertical Tabs.
- Android: Automatic in-place upgrade versioning synced from `package.json` (`versionCode` and `versionName`).

## 1.3.0
- Desktop: Find in Page (Ctrl+F), Zoom controls (Ctrl+=/-/0), Fullscreen (F11), Print (Ctrl+P), Save as PDF, and tab session restore on startup.
- Desktop: Vertical tabs layout, tab groups, loading progress bars, and Ctrl+Tab / Ctrl+1-9 shortcuts.
- Privacy: Per-site Cookie & Site Data Inspector, Reader Mode, and HTTPS-Only strict mode.
- Android: Load progress bar, Desktop Site toggle, Find in Page bar, system DownloadManager integration, and Share sheet.

## 1.1.0
- New: Clean Tracking Links - strips utm_*, fbclid, gclid etc. on typed URLs and link clicks (Settings > Privacy).
- New: Panic Wipe (Ctrl+Shift+Backspace) - closes all tabs and erases history, cookies, cache and downloads.
- Android: tracking-link cleaning on address-bar navigation and a Panic Wipe button in the menu.
- Fix: domains like `10.com` were treated as local and opened over http; private ranges (incl. 172.16-31.x) now detected properly.

## 1.0.0
- Initial release for Windows x64 and Android.
- Multi-tab Chromium browsing on desktop and embedded native WebView on Android.
- Ad and tracker filter engine, third-party cookie blocking, DoH options, and site permission prompts.
- Ephemeral Private Mode, local bookmarks/history/downloads, and built-in PRIVA Video Player.
