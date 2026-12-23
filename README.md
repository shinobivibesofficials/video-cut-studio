# Video Cut Studio

A zero-subscription-cost, mobile-first video editor starter project. The first release is a local-first PWA that can be wrapped for Android with Capacitor.

## What works in this starter

- Import local video and image files.
- Add media to a sequential video timeline.
- Select clips, trim their in/out points, split clips at their midpoint, duplicate and delete.
- Change playback speed and canvas ratio (9:16, 16:9, 1:1).
- Add text overlays and preview them.
- Import and preview audio files; add audio track blocks to the timeline.
- Render video and image clips to WebM using browser Canvas + MediaRecorder.
- Store project metadata locally in IndexedDB.
- Install as a PWA where supported.

## Important MVP limitations

This is a working foundation, not a full professional NLE yet.

- Export is WebM, not MP4. Browser codec support varies.
- Audio tracks can be imported and previewed, but are not mixed into the exported file in this first build.
- Video clip source audio is muted during export.
- Transition selection is stored in project editing state but not yet rendered.
- Project data and imported media blobs are saved locally in IndexedDB on the same browser/device. Storage quotas vary by device; keep backups of original media.
- The export renderer processes clips sequentially and can be memory/CPU intensive on phones. Try 720p for longer videos.
- The current timeline uses a simple sequential track; drag-and-drop rearrangement and multi-track compositing are planned.

## Run locally

Requires Node.js and npm.

```bash
npm install
npm start
```

Open `http://localhost:8080` in Chrome. For PWA install testing, use HTTPS or localhost.

## Android packaging

Capacitor needs a web asset directory. This project keeps source files at the repository root; copy the web app into `web/` before syncing:

```bash
mkdir -p web
cp index.html styles.css manifest.webmanifest sw.js web/
cp -r js web/
npx cap add android
npx cap sync android
npx cap open android
```

Open the generated Android project in Android Studio and build a debug APK. Android Studio and the Android SDK are free. The Google Play developer registration fee is not free; publishing is not required to install a locally built APK.

If `android/` already exists, skip `npx cap add android` and run `npx cap sync android`.

## Suggested development roadmap

1. Product requirements, user flows and original visual identity.
2. Design system and responsive editor screens.
3. GitHub repository and repeatable local build.
4. Timeline engine, trim/split and preview.
5. Durable media/project storage and optional cloud sync.
6. Device testing, performance profiling and export regression tests.
7. Android packaging, privacy review, accessibility and release preparation.

## Copyright and licensing checklist

- Do not copy CapCut/Premiere/other editor branding, proprietary UI assets, templates, sounds or effects.
- Use original code and original UI artwork.
- Use media you created, public-domain works, or content with a licence that permits your intended use.
- Check each font, music track, stock clip, plugin and dependency licence before shipping.
- User-imported media remains the user's responsibility. This app does not grant rights to it.
- This starter uses no paid API, cloud backend or third-party media asset.

## Repository structure

```text
video-cut-studio/
├── index.html
├── styles.css
├── js/
│   ├── app.js
│   ├── exporter.js
│   └── storage.js
├── manifest.webmanifest
├── sw.js
├── capacitor.config.json
├── package.json
└── README.md
```

## Next engineering milestones

- Persistent media blobs in IndexedDB, not only project metadata.
- True multi-track timeline with drag-and-drop.
- Audio mixing with Web Audio API during export.
- Per-clip text timing and overlay positioning.
- Crossfade and transition rendering.
- MP4 export through a carefully selected native Android/iOS media pipeline.
- Automated tests for trim, split, duration math and export.
