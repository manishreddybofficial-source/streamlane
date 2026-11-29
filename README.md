# Streamlane

An independent personal video web app prepared for GitHub Pages. This source has no Higgsfield runtime, authentication, SDK, inspector, or hosting dependency.

## Features
YouTube links and embedded playback, configurable Invidious search, local and HTTPS video files, watch later, likes, history, playlists, queue, import/export, speed, captions, loop, fullscreen and picture-in-picture where supported. Library data stays in the browser.

## Run
Requires Node.js 22.12 or newer. Run npm ci, then npm run dev. Run npm test and npm run build before deploying.

## GitHub Pages
Push to main and set Settings → Pages → Source to GitHub Actions. The included workflow tests, builds and deploys the static app. Repository path is set from GITHUB_REPOSITORY. For a custom domain or user site, configure PAGES_BASE=/ when building.

## Playback limits
This is a video website, not a browser. YouTube embeds may show ads. Browser-level ad blocking belongs in a browser such as Brave. Community sources can be unavailable or provide only streams unsupported by this player. Private, paid, restricted or non-embeddable videos may not play.

## Moving an existing library
Browser storage is origin-specific. Export your library from the old site, then import it on the new GitHub Pages URL. No video files or account credentials are exported.

## Privacy
No app account or server database is required. YouTube, thumbnail, font and search providers receive relevant requests. Direct and local media stay session-scoped. Offline support shows connection guidance; it does not download or cache online videos.
