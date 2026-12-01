# Third-party components
Streamlane is independent of Opera, Brave, YouTube and VideoLAN.

- Electron / Chromium: https://github.com/electron/electron — MIT plus runtime third-party notices.
- Brave adblock-rust 0.13.6: https://github.com/brave/adblock-rust — MPL-2.0, used unmodified through adblock-rs. Native module and license are included.
- Brave adblock resources: https://github.com/brave/adblock-resources/tree/502dd908896e93a9c02f56354bdb983f80efca94 — MPL-2.0. Base64 resource contents are the corresponding source text, preserved in assets/resources.json.
- uBlock Origin resources: https://github.com/gorhill/uBlock/tree/44e9c60956c3ab280cb809f8b15515a3384f46d3 — GPL-3.0-or-later. The used scriptlet sources, web-accessible resources, redirects source and license are included under assets/upstream/ublock. They retain their own license and copyright notices.
- Filter data is supplied by EasyList, EasyPrivacy, uBlock Origin and Brave. Original source URLs and list headers, including notices, are preserved in assets/brave-filters.json. Lists are used under their respective licenses, not the Streamlane source license.
- Playwright: https://github.com/microsoft/playwright — Apache-2.0, development only.
- electron-builder: https://github.com/electron-userland/electron-builder — MIT, development only.

The application source is MIT; third-party components and aggregated filter resources retain the licenses listed above. Source revisions are also recorded in assets/upstream/SOURCES.json. No changes to Brave's native engine or upstream scriptlet bodies are made.
