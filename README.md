# Streamlane

Streamlane now includes a desktop browser in [desktop/](desktop/README.md), alongside the original video website.

## Desktop browser
Opera-inspired sidebar and speed dial, real Chromium tabs, network ad/tracker blocking, YouTube-specific protection, bookmarks, history, downloads, and a separate video player with seek, volume, speed, loop, fullscreen and always-on-top controls.

Download the **Streamlane-Windows** artifact from a successful [Build Streamlane Desktop run](https://github.com/manishreddybofficial-source/streamlane/actions/workflows/desktop.yml). Extract it and run the installer or portable app. See [desktop documentation](desktop/README.md) for setup, features and limitations.

Desktop browser features require the installed application. The Pages website cannot block requests across other websites or replace a desktop browser.

## Original video website
The root React project remains the personal video web app prepared for GitHub Pages. It supports YouTube embeds, configurable community search, local/HTTPS video, watch later, likes, history, playlists, queue and import/export. YouTube embeds may show ads.

Requires Node.js 22.12 or newer:
~~~
npm ci
npm test
npm run build
npm run dev
~~~
Push to main and use the existing GitHub Actions Pages workflow to deploy the web app. Library data is stored in the browser and can be exported/imported when moving between origins.
