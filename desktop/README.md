# Streamlane Desktop

A Windows desktop browser with an Opera-inspired sidebar, tabs, speed dial, bookmarks and history; network ad/tracker filtering; and a separate video player with playback controls.

## Install
Download the **Streamlane-Windows** artifact from the successful **Build Streamlane Desktop** GitHub Actions run. Extract the artifact, then run the setup EXE, or extract the inner portable ZIP and run Streamlane.exe. The application is currently unsigned. SHA256SUMS.txt identifies the built files.

The GitHub Pages address still serves the original video website. Browser-level filtering and desktop windows require this desktop application.

## Use
- Enter an address or search in the address bar. Ctrl+L focuses it.
- Ctrl+T adds a tab; Ctrl+W closes one; Ctrl+Tab changes tabs.
- Click a video to play it. By default, it moves to a separate Streamlane Player window.
- Browse in another tab while the video keeps playing. Back to tab, or closing the player, returns the original page and video.
- Use the player controls for pause, seek, volume, speed, loop, fullscreen, and always on top.
- Ctrl+Shift+P or the toolbar player button detaches a video manually.
- Easy setup can disable automatic video pop-out.
- The shield button shows actual blocked-request counts and filter update status. Site protection can be disabled for troubleshooting.
- Use the rail video button to play a local file.

## How it works
Electron WebContentsView supplies real browser tabs. Untrusted websites run sandboxed with Node integration disabled, context isolation and web security enabled. Local UI commands verify sender identity. Camera, microphone, location and notification requests prompt before access. External/system URL schemes are not launched.

The player moves the existing web contents into another native window. It keeps the video element, page login session and blob/MSE stream intact, instead of extracting or downloading the media. Main-page media is observed by an isolated preload. Embedded-frame media is inspected and controlled through ordinary page JavaScript, with no Node integration in child frames. The OS sandbox is forced on. Only the selected media frame receives player commands.

Network filtering now uses Brave's actual open-source adblock-rust engine through adblock-rs 0.13.6. The bundled lists come from Brave's default ads, privacy and first-party catalog, including EasyList, EasyPrivacy, uBlock Origin and Quick Fixes. Lists refresh on launch, every two hours, and on request. Last-good lists remain active if a refresh fails. A small offline fallback is included.

Brave/uBlock Origin scriptlet resources are built from pinned upstream source revisions. The engine resolves dependencies and emits one bundle per document; it runs in a private main-world scope before page scripts, including on YouTube. CSS, typed procedural filtering, redirects, exceptions and tracking-parameter removal are connected to the browser. Media detection stays in an isolated preload. Resource code updates require a new application build; filter data updates do not.

## Practical limits
Ad blocking is best effort. YouTube can change its player and server-inserted ads may not be removable. Streamlane uses Brave's adblock-rust engine but is not the Brave browser and does not include all of Brave Shields' browser integrations. Sponsored segments inside a creator's actual video are not removed. Test results do not guarantee every live YouTube account, region or ad experiment.

This is a VLC-style interface, not the VLC/libVLC engine. Supported codecs depend on Chromium; DRM services needing Widevine, unsupported local codecs, canvas-only video players, or unusual closed-shadow players may not work. Video focus mode hides the original site's overlays; return to the tab for site-specific captions, quality or login controls. Live streams have no finite seek bar. Pop-out is triggered by user-activated video playback, not every autoplay advertisement.

No VPN, password manager, extension store, Google sync, or signed automatic application updater is included. Browser history and settings are local. Source and build artifacts are on GitHub; browsing history is not uploaded there.

## Develop
Requires Node.js 24 and Rust 1.100 on Windows. The CI workflow checks out the pinned uBlock Origin resources under .vendor/ublock before bundling. Use the provided workflow for a complete reproducible build.
~~~
cd desktop
npm install
npm test
npm run prepare:filters
npm run test:shields
npm run test:integration
npm start
npm run dist:win
~~~
The workflow uploads the resolved package-lock.json with its test records. Direct dependencies are version pinned. Keep Electron updated before distributing builds.

## Validation
Unit tests cover address and protocol handling, control validation, native ad matching, redirects, exceptions, conditional lists and scriptlet isolation. A dedicated real Electron suite verifies document-start uBO scriptlets under CSP, JSON pruning without damaging streaming data, CSS and dynamic procedural ad hiding, and disabling protection for a site. Windows integration tests launch the actual Electron app and exercise tab navigation, privilege isolation, blocked requests, bookmarks/history, and auto pop-out / return with playing videos in both the main page and an iframe. Child-frame tests also check that Node globals remain unavailable. Live YouTube validation must still be performed against the user's account and region.
