# Changelog

## 2.0.2
- **Stitch AMOLED Obsidian Rebuild & Glossy Transparent Logo**: Incorporated all Stitch P0/P1/P2 suggestions (translucent floating dock, swipe-omnibox tab switching, 44dp touch targets, dark-favicon contrast pills, undo-close tab snackbar, biometric vault reveal & 30s clipboard auto-clear, live Privacy Dashboard audit log, offline archive search, persistent Reader Mode typography, and in-app GitHub release checker) plus the glossy transparent PRIVA wordmark and Android launcher icons.
- **YouTube Dock Controller, Audio DJ & Ultra-Low-Battery Lock**: Added inline YouTube/audio quick controls, Pure Audio + DJ/EQ (`100%–200%` loudness boost, speed, bass/warm/vocal EQ, sleep timer), PRIVA Radio queue, Split-Screen Dual Tab View, Floating Chat-Head Tab Bubble, double-click volume skip, Stealth Curtain & Pocket Guard (`144p` audio-only while locked with automatic video restore on unlock), and Android incoming-call + headphone-disconnect auto-pause.
- **Security & Privacy Hardening**: Added bounce-redirect unwrapping, Local Network Access Guard, CNAME cloaking defense, WebRTC UDP leak protection, 24-hour sensitive permission auto-expiry, and AES-256-GCM vault encryption.

## 2.0.1
- **YouTube Playback & Shield Stability**: Fixed `m.youtube.com` false-positive Picture-in-Picture pause loop, prevented unbuffered MSE seek stalls, switched DNS-over-HTTPS to automatic with Google DoH fallback + QUIC disabled for reliable chunk streaming, and preserved YouTube recommendations/session across Panic Wipe.
- **Branding & Audio/Background Polish**: Added the Option 3 Eclipse PRIVA logo, MediaSession lock-screen/notification controls, and lossless audio pitch preservation.

## 2.0.0
- **Native React Stitch Redesign (Built From Scratch)**: Replaced static iframe mockups with a clean, full-bleed React mobile browser (`StitchMobileApp.tsx` + `stitchTheme.css`) implementing the Stitch Obsidian Glass design system without fake status bars, fake gesture bars, `390px` phone frames, or dummy data.
- **100% Real End-to-End Wiring**: Connected Home/Private start screen, Shortcuts, Recent History, Active WebView browsing, Link Peek modal, Tilt-to-Veil, Tap-to-Zap, Panic Wipe, Tab Switcher, Liquid Glass Tool Center, PDF & Docs Studio, Reader Mode, Media Player, Biometric Vault, Offline `.mht` Archive, Bookmarks, History, Downloads, and Settings directly to `window.priva` and Android native plugins.

## 1.9.1
- **Full Interactive Stitch Wiring**: Fixed `priva-stitch-runtime.js` to override inline screen stubs with the live parent `window.PRIVA_API`, wired search forms, search engine cycling, voice search, recent site rows, active URL editing, reload/back/forward/new-tab actions, tab cards, customize/clear-history/share/PiP/screenshot buttons, and live blocked/tab counters.

## 1.9.0
- **Stitch Android Redesign UI (Active Frontend)**: Replaced the legacy mobile UI with the 19-screen Stitch Obsidian Glass Android UI (`01_home_new_tab` through `19_offline_reading_page_archive`) via `StitchMobileApp` and `priva-stitch-runtime.js`.
- **Unified `window.PRIVA_API` & Native Android Modules**: Added zero-cookie `fetchSiteLogo` + `openLinkPeek`, `RecognizerIntent` voice search, `SensorManager` Tilt-to-Veil, `TextToSpeech` reader playback, `PictureInPicture` mode, `MediaStore` full-page screenshots, `ShortcutManagerCompat` home-screen pinning, `PrintManager` dark-mode PDF export, and `.mht` offline web-archive storage.

## 1.8.2
- Rebranded desktop and mobile UI with warm neutrals, coral and mint accents, editorial typography, and a new PRIVA mark.
- Updated the New Tab and shared controls while preserving appearance settings and browser features.

## 1.8.1
- Extended the calm Safari-inspired visual system across browser screens with unified surfaces, accent colors, subtle elevation, and 12px corners.
- Smoothed shared controls and made glass blur/tint follow appearance settings; preserved wallpaper previews and browser behavior.

## 1.8.0
- Redesigned browser chrome, New Tab, and mobile navigation with calm neutral surfaces, consistent spacing, and an accessible accent-led palette.
- Standardized borders, corner radii, touch targets, responsive tab switching, and reduced-motion behavior while preserving appearance settings.

## 1.7.6
- Mobile tab switcher: new "Reopen closed tab" button.
- Button press pulse follows the accent colour; duplicate CSS animations removed.

## 1.7.5
- Animated buttons, icons, toggles, sliders and checkboxes.
- Fix: centered popups jumping, full-screen overlays showing edges, lopsided toggle, focus box on sliders, image flicker.

## 1.7.4
- **Appearance & Themes** is now one tab (modes, wallpapers, glass, corners, layout).
- **Glass style** (Off / Light / Strong) with blur and tint sliders and a live preview. Strong auto-falls back to Light on weaker phones.
- **Corner style**: Rounded or Square.

## 1.7.3
- **Clean UI**: neutral flat look - blue system accent instead of purple, no gradient text/glows/decorative blur, tighter radii, calmer labels, thin neutral scrollbars, flat default wallpaper. Existing purple accent setting is migrated automatically.
- Fix: page-script ad-hiding tests now match the faster grouped selector scan.

## 1.7.2
- Smooth UI animations (tab open, popups, staggered cards, hover lift), reduced-motion aware.
- **Themes tab** (Settings): clean theme cards, 12 solid colours + custom picker, 10 gradients, 10 nature photos (incl. Machapuchare, from Wikimedia Commons) and your own gallery photo as New Tab wallpaper.
- **Safari Light theme** (Settings > Theme): SF font, translucent chrome, blue accent, pill fields. Desktop and Android.
- **Less page lag**: ad hiding no longer forces layout reflow (textContent instead of innerText), uses 1 combined selector query per node group, de-duplicates observer work, runs on idle time, and the ad-skip poll pauses in background tabs.
- **PDF/Docs speed**: big phone photos are downscaled (max 2400px) before PDF conversion, previews use the lighter copy, non-PNG/JPEG images become JPEG instead of huge PNG, and Compress never returns a file bigger than the original.
- **UI**: clear disabled-button state, press feedback, keyboard focus ring, 36px minimum touch targets on phones, lighter backdrop blur on Android to cut scroll lag.

## 1.7.1
- **Structure-Safe Ad Blocker (All Sites)**: Replaced destructive `el.remove()` with CSS collapsing + layout-guard checks (`<main>`, `<article>`, `<video>`, `<form>`, long text), scoped YouTube-only selectors to `youtube.com`, throttled `MutationObserver` scans with `requestAnimationFrame`, and returned neutral JS/JSON/VAST stubs for blocked ad scripts.
- **Smart Popup Blocker & Analyzer (All Sites)**: Added user-activation gating on `window.open()`, `about:blank` popunder guard, transparent full-screen click-hijack overlay neutralization, live Popup Analyzer log in Shields, 1-tap `Allow Once` popup toast, and per-site `Site Broken?` (Network-Only Safe Mode) toggle.

## 1.7.0
- **Mobile Gestures, Haptics & Micro-Logo**: Added crisp vector `PrivaMicroLogo`, native Android haptic feedback, pull-to-refresh on WebView, auto-hide bottom dock on scroll, swipe-down on top omnibox for tab grid, and long-press Link/Image context menu sheet (`Open in New Tab`, `Private Tab`, `Copy Link`, `Save Image`, `Share`).
- **Tab Previews, Biometric Lock & Reader Mode**: Added live scaled WebView tab thumbnails, optional biometric lock for Private Tabs, and native Mobile Reader Mode overlay.
- **Privacy & Shields Upgrades**: Added per-site Cosmetic Element Picker (`Hide Element`), expandable Live Request Log in Shields popover, custom cosmetic rules, and Data Saver mode.
- **Android System Integration**: Added launcher App Shortcuts (`Private Tab`, `PDF Scanner`, `Quick Search`), `ACTION_VIEW` default browser intent handling, and in-omnibox QR code scanning.
- **PDF Studio, New Tab & Encrypted Backup**: Added AES-256-GCM `.priva` PDF Lock/Unlock, post-export Quick Share bar, page reordering (`↑`/`↓`) in Scan/Images/Merge, New Tab Focus Presets (`Minimal`, `Balanced`, `Studio`), and passphrase-encrypted `.priva` Settings/Bookmarks/Shortcuts backup & restore.

## 1.6.3
- **Optical Logo Re-centering**: Cropped and centered the `bv3` prism logo by its solid optical core (`alpha > 100`, brightness-trimmed) across `assets/priva-logo*`, `build/icon.*`, Android `mipmap-*` & `splash.png`, and GitHub GIFs.
- **Android 13+ Monochrome Adaptive Icon**: Added `ic_launcher_monochrome.png` and `<monochrome>` support in `ic_launcher.xml` and `ic_launcher_round.xml` for Material You themed home-screen icons.

## 1.6.2
- **Android Permissions & File Picker**: Added `CAMERA`, `RECORD_AUDIO`, `ACCESS_FINE_LOCATION`, `POST_NOTIFICATIONS`, and media/storage permissions in `AndroidManifest.xml`, first-launch permission prompt in `MainActivity`, and WebView `onPermissionRequest`, `onGeolocationPermissionsShowPrompt`, and `onShowFileChooser` handlers.
- **Performance & Lag Fixes**: Isolated the New Tab 1-second clock tick into `<NewTabClock />`, enabled `LAYER_TYPE_HARDWARE` on Android WebViews, throttled native `setBounds` updates with `requestAnimationFrame`, and reduced mobile backdrop blur overhead for 60fps scrolling.
- **PDF & Docs Studio Fixes**: Fixed `pdfjs-dist` worker/canvas memory leaks, revoked Blob `ObjectURL`s on item removal/unmount, added UI thread yielding during multi-page PDF work, and reused a single Tesseract worker for batch offline OCR.
- **Mobile UI Polish**: Centered `.mobile-tap-target` icons, gave the unfocused bottom pill ~50px more URL space, added omnibox focus quick-action chips (`Paste & Go`, `Copy URL`, `.com`, `.org`, `/`), upgraded Menu sheet (`grid-cols-4`, current site card, bottom-mode nav controls, swipe-down to dismiss), and added a `Clear` action to `MobileTabGrid`.

## 1.6.1
- Brand: Redesigned PRIVA logo (`bv3` faceted obsidian-violet prism shield) with transparent PNG/SVG assets, Windows `.ico`, Android adaptive launcher icons & splash screens, and updated animated GitHub GIFs.
- Responsive UI: Centered mobile floating pill dock (`max-w-xl`) for tablets/landscape, fluid clamped New Tab clock (`clamp`), scrollable 4-segment glass pill, compact Desktop split-screen tabs (`min-w-[84px]`), and auto-collapsed sidebar below `720px`.

## 1.6.0
- UI: Obsidian Glass redesign featuring floating bottom pill dock on Android, 4-segment Start/Bookmarks/Reading List/History top glass pill, 4-column squircle Favorites, and frosted Reading List cards.
- Docs & PDF Studio (`priva://docs`): Offline PDF Scanner with on-device ML/CV edge detection, interactive 4-corner perspective dewarp, offline OCR (`tesseract.js`) searchable layer, smart auto-naming, Signature Pad, PDF Compressor, live page thumbnails, Scrub Metadata, Merge, Split, Rotate/Delete, Images-to-PDF, Watermark, and Doc Reader.
- Home Screen: Added all 9 PDF & Document tools directly to the New Tab Hub.
- Downloads: Added rename + choose save path on Desktop (`askWhereToSave` + renamed filename sync in `DownloadManager`) and Android (`Save Download` rename/location sheet + native `ACTION_CREATE_DOCUMENT` SAF file picker for local PDFs).
- Privacy & Sharing: Added `androidx.webkit` Multi-Profile Private Tabs on Android, Private QR Share & offline Camera QR Scanner, Reader Mode one-tap Save PDF, 30s Private Clipboard auto-clear, and auto-refresh filter list settings.
- Fixes: Fixed Android bottom popover `column-reverse` cascade bug, Desktop `WebContentsView` overlay hiding for context menus/prompts/QR, live `Force Dark Sites` re-injection, and Android path-rule token syncing.

## 1.5.0
- History: Add JSON import/export on desktop and Android; validate imported web URLs, skip duplicates and internal/private URLs, and enforce backup size and entry limits.
- UI: Add a shared local Inter design system, daily new-tab wallpaper rotation, accessible shortcut controls, and clearer download errors and empty states.
- Performance: Split secondary pages into lazy-loaded routes and add mobile/desktop chunk reports; mobile initial entry plus preloads fell from 106.8 KB to 90.1 KB gzip (15.7%), below the 250 KB target.
- Performance: Coalesce same-tick mobile tab updates, batch privacy-stat notifications, and throttle native progress updates; Android metrics no longer present estimated memory or zero CPU as measured values.
- Privacy: Stop sending UI-only favicon lookups to Google's external favicon service; use same-origin or already-local icons with an initials fallback.
- Android: Add automatic top-bar placement on tablets and bottom placement on phones, with a saved Top/Bottom/Automatic setting and popovers opening into available space.
- Android: Show retryable DNS/network error pages and synchronize status/navigation bar icon contrast with the selected light or dark theme.
- Mobile UI: Include mobile sources in Tailwind scanning so production flex ordering and the one-handed bottom omnibox layout are applied correctly.
- Android: Route hardware Back through open sheets, find controls, omnibox popovers, page history, new tab, and tab closing before minimizing; refresh native WebView bounds on keyboard, viewport, and orientation changes.
- Mobile: Add app/internal-page recovery boundaries and keep permission prompts and notifications clear of safe areas and the bottom omnibox.
- Android: Restore the correct native WebView after closing the active tab, including when a new tab must be created.
- Build: Added React Hooks linting, normalized text line endings, and removed Node module-type warnings from lint and CSS config loading.
- Release: Derive Android version from package metadata, publish release notes from this entry, and include an APK SHA-256 checksum.

## 1.4.6
- Privacy: Remove known ad and player overlay elements at initial load and after DOM changes; structured diagnostics include selector path, timestamp, and quick selector reappearances.
- Privacy: Show the full blocked request URL and matched filter rule in the Privacy Dashboard; log popup blocks with their rule.
- Privacy: Parse modifiers on slash-prefixed rules correctly and block third-party VPAID JavaScript paths.
- Android: Report native ad/tracker blocks with the matched domain or path rule and respect the separate ad/tracker toggles.

## 1.4.5
- Android: Kept the address/search bar at the bottom regardless of legacy saved position settings, and removed the obsolete top-position controls.
- Android: Added bottom safe-area padding to the navigation bar so controls remain clear of the system home indicator.

## 1.4.4
- Android: Fixed edge-to-edge `WindowInsets` (`systemBars`, `displayCutout`, and `ime`) in `MainActivity.java` so nothing overlaps the top status bar, notification shade, camera cutout, or bottom system navigation bar.
- Android: Kept the bottom navigation taskbar (`min-h-[52px]`) always visible above system bars with matching `#09090B` dark system bar styling and zero white launch flash.
- Responsive: Tightened mobile padding and clock scaling across New Tab, Settings, Bookmarks, History, Downloads, Privacy Dashboard, and Performance pages (`p-4 sm:p-6`, `text-4xl sm:text-6xl`, `min-w-0` inputs).

## 1.4.3
- Android: Added `windowSoftInputMode="adjustResize"` so the bottom omnibox rides cleanly above the soft keyboard instead of being hidden.
- Android: Locked viewport to `100dvh` with `overflow: hidden` / `overscroll-behavior: none` to prevent blank gaps and clipping when resizing or scrolling.
- Android: Fixed Onboarding modal centering (`.mobile-overlay-center`) and added it to `hasBlockingOverlay` so the native WebView never paints over it.
- Android: Added `max-height` + scrolling to omnibox popovers (suggestions, Shields, search engine menu) so they never clip off-screen.
- Android: Added explicit ProGuard `-keep` rules for `org.priva.browser.**` and Capacitor plugin annotations in release builds.

## 1.4.2
- Privacy: Added 135+ high-impact ad, native, header-bidding, video/streaming pre-roll, and popunder/redirect domains to built-in filter rules.
- Privacy: Added cosmetic hiding for Google AdSense/GPT, Taboola, Outbrain, MGID, and ad iframes.
- Privacy: Blocked `window.open` popunders targeting known ad networks and blocked top-level ad/popunder redirects in Android WebView.
- Android: Expanded `shouldInterceptRequest` ad-path blocking (`/pagead/`, `/adsbygoogle`, `/adserver`, `/popunder`, `/ima3.js`, `/vast.xml`, `/vmap.xml`, `/preroll`, `/midroll`).

## 1.4.1
- Android: Fixed release signing pipeline so tagged releases are consistently signed with the permanent release keystore (enables in-place updates without uninstalling).
- Android: Added fullscreen HTML5 / YouTube video playback (`onShowCustomView` / `onHideCustomView`) with hardware back exit.
- Android: Fixed same-site YouTube and streaming pre-roll ad blocking paths while preserving `googlevideo.com` / `ytimg.com` / `ttvnw.net` / `vimeocdn.com` / `dmcdn.net`.
- Android: Fixed premature loading spinner / progress bar flicker on `onReceivedTitle`.
- Privacy: Live Force Dark Sites toggling without page reload, and restored video `muted` / `playbackRate` state after skipped ads.
- Privacy: Removed `.ytp-ad-module` from CSS hiding so skip buttons remain clickable if an ad appears.
- Desktop: Fixed horizontal unified tab bar drag-region overflow behavior.

## 1.4.0
- UI: Website favicons with initial fallbacks across tabs, shortcuts, bookmarks, history, address bar suggestions, and the mobile tab grid.
- UI: Google set as default search engine with colored engine badge and one-tap switcher (still customizable to DuckDuckGo, Brave, Startpage, or Custom).
- Desktop: Unified single-strip tab bar and window chrome in horizontal mode, plus a live Privacy Shield ring on the New Tab page.
- Android: Bottom omnibox by default (switchable to Top in Settings/Menu), swipe left/right on bottom bar to switch tabs, swipe up for the searchable/filterable tab grid, Force Dark Sites toggle, and quick first-run setup.
- Privacy: Stronger streaming pre-roll/VAST/video ad blocking rules and skip helpers while keeping legitimate video CDNs allowlisted.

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
