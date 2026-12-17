# IPTV for VIDAA TV — 0.2.4 preview

A responsive, remote-controlled HTML5 app port of the IPTV Android project. It uses ES5 JavaScript and XHR for broad browser compatibility. The HTML5 media engine and firmware still determine which streams and features work; no actual VIDAA model has been tested yet.

## Install once and update automatically

Enable GitHub Pages under repository Settings → Pages → Deploy from a branch → `main` → `/(root)`. Wait for publication. URL: `https://sadique6571.github.io/IPTV-VIDAA/`. Open the TV browser first and verify this URL opens. Where supported, enter `hisense://debug`, add app name IPTV, the URL, 1080p (or 720p on HD models), and Install. On a newer TV with activated VIDAA DevKit, register the same URL using the DevKit pairing flow. These are developer installation methods; model/firmware restrictions can prevent installation. No TV firmware update or APK is needed. USB import is for M3U/JSON files if the file picker exposes USB, not app installation.

The app checks `version.json` at startup and every 30 minutes; new builds are applied when playback, recording, downloads and editing are idle. The host must expose the new files at the registered URL. GitHub Pages updates from `main`; turn on Pages once before using it. Favorites and progress remain on the same browser origin. App updates are separate from signed channel and movie route refreshes.

## Features

- Live TV and Movies & Series, lists/cards, search, favorites, recent, channel number entry, categories and channel ordering; Islamic channels only in their own category when viewing All.
- Bundled channel M3U, original backup sources, signed channel catalog, alternative routes and signed movie route refresh. Native HTML5 player uses direct browser-compatible HTTP(S) URLs, tries backups, and shows playback status. The preferred resolution applies to explicit quality sources; native adaptive playback is firmware-controlled. Time-shift is limited to the media engine's seekable window. VOD resume, seek, previous/next and auto-next episode, audio track selection and English captions when exposed. SRT is converted to WebVTT when the caption server permits access.
- Multiple M3U playlists, URL/file import, refresh and removal. Xtream login supports a provider's HTTPS M3U endpoint; credentials are not saved for Xtream sessions. Sources must allow browser access where cross-origin requests are required. HTTP streams can be blocked by HTTPS mixed-content rules.
- Authorized movie/series JSON catalog import with posters, sources, resolutions, episodes and English captions; see `catalog.example.json`. Catalog items and episodes may include a `resolver` URL that returns JSON `{ "sources": [{ "url": "...", "height": 720 }], "english": "..." }` at playback time, for an authorized provider with temporary media links. The real Android MovieBox proprietary authentication and playback resolver is not ported. It requires a supported authorized provider interface. No expiring test links or client credentials are embedded. The signed movie route feed applies by matching provider/subject ID and season/episode; it is not a title catalog. Mitti De Baway uses signed public episode metadata when available and opens official YouTube watch pages (not a standalone built-in direct video player).
- English and Roman Urdu navigation labels; core detailed settings remain English. Picture/aspect, gradient, data-saver preference, low-RAM list limit, resume, history, diagnostics and local backup. Usage counter measures app HTTP response text only, not native video bytes. Sync uses the optional paired LAN companion.
- Recording inside the player turns Record into Stop and saves locally via MediaRecorder where supported. Local recording is memory-limited (128 MB) and requires a supported capture API and sufficient IndexedDB storage. For more reliable HD recording, downloads, renaming and export, use the companion below. Scheduling requires IPTV to remain open. Protected streams cannot be recorded. Companion saves stream-copy MP4 when possible, otherwise MPEG-TS. Local MediaRecorder format depends on the browser.

## Optional private LAN companion

For older VIDAA media engines, signed feeds may not support browser Ed25519. The companion verifies the existing Android/PC public signatures using Node crypto, caches the last valid feed, and provides same-origin responses. It also uses FFmpeg to record/download compatible direct streams with stream copy, retries alternate sources when no complete data arrives, and saves recordings automatically on Stop. No third-party service or API keys are required. It does not proxy arbitrary playback requests or impersonate streaming services.

Requirements: Node.js 20+ and FFmpeg on PATH. From the extracted release on a trusted PC, run:

Linux/macOS:
```
IPTV_HOST=0.0.0.0 node server.js
```
Windows PowerShell:
```
$env:IPTV_HOST='0.0.0.0'; node server.js
```
On the TV open `http://PC-LAN-IP:8080/` or register that URL in the developer installer. Enter the displayed temporary pairing key under Settings → Channel sources → Set up recording / sync companion. Keep the PC and TV on the same LAN; do not expose the port to the internet. Recordings/downloads are stored in `iptv-data` (or `IPTV_DATA_DIR`). Only one FFmpeg job can run at a time, limited to 3 hours / 4 GB. The companion checks the public IPTV-VIDAA repository on startup and every 30 minutes, stages the web files from one exact commit, and switches the active hosted build only after all assets are present. TV app updates are automatic at this URL too. Companion server executable changes still require updating/restarting the PC process. A GitHub Pages installation cannot access companion APIs across origins; use the companion URL for its features. The companion itself is optional but needed on TVs without capture/download APIs.

## Known limitations

The port is not yet equivalent to every Android capability. MovieBox proprietary resolver/Tamasha dynamic resolver, native platform network byte meter, Android keystore, exact one-hour HLS timeshift, unattended recording with TV off, encrypted account storage, official app-store distribution, and full older Presto engine support are not available at present. Signed feeds are verified on compatible modern browsers or via the companion. The TV's HLS/DASH support, audio tracks, caption handling, storage, USB picker, TLS and launcher installation depend on firmware; real device validation is required. The bundled channels are source candidates, not a claim that each is currently playable.

### Browser regression tests

Run `npm install --no-save --ignore-scripts playwright@1.51.1 hls.js@1.5.18` and `node tests/browser.cjs` with Chrome and FFmpeg installed. The suite uses generated, authorized test video, not third-party streaming accounts. Chromium uses the pinned HLS.js fallback when native HLS is not reported; fallback requires access to jsDelivr and compatible CORS headers. Companion recordings use MP4 remux where compatible, retaining TS otherwise. Actual VIDAA hardware, codecs, and live provider availability remain separate tests.

### Authorized dynamic sources

Configure **Settings → Channel sources → Live provider resolver URL** with an authorized endpoint template such as `https://provider.example/resolve/{id}`. The response is JSON with `sources` (each with URL, optional height and format: hls) and optional English subtitle URL. A movie/episode resolver can return the same schema. A failed expired source is resolved again once, keeping the last watch position. Recording starts with the source currently playing. Fresh signed catalogue links are considered before bundled sources. No proprietary login credentials, spoofing, or DRM bypass are included.

Run `node tests/live-smoke.cjs` after installing the test dependencies to observe current bundled channel endpoint responses and AAN playback from the executing network. A media response does not prove sustained playback; region, authorization and CORS constraints still apply.

### Bundled logos and movie index

The channel list has browser-compatible logo URLs from the verified IPTV catalogue. Available logos from IPTV-Releases are embedded as PNGs so that they work without fetching images from that service. Remaining logos use the signed catalogue URLs and fall back to channel initials if unreachable. The verified movie index is displayed as title/year metadata, not playable content; entries without a playback route are explicitly marked Source not connected. An authorized movie resolver template or JSON catalog provides playback. Official Mitti De Baway episode metadata has an offline snapshot and is refreshed through the signed feed.

### TV layout and provider adapters

The Home screen uses the Android project’s curated JustWatch discovery snapshot with genuine title/poster metadata and six TV columns. This is discovery metadata, not a streaming entitlement. MovieBox-compatible authorized JSON catalogs can specify provider moviebox, providerId/subject ID, metadataId (TMDB), sources, seasons and episodes. Settings → Channel sources → Movie & series catalog URL accepts the authorized catalog URL, MovieBox resolver template {id} (optional {season}, {episode}), and a VidQueen-compatible authorized HTTPS embed template {tmdb} or {id} (optional {type}, {season}, {episode}). The embedded backup keeps the provider’s own controls and does not expose native CC, quality, download or recording; it runs in a restricted frame and may be blocked by the provider. No private provider login, credentials, or restriction bypass is included. Generated test media validates both adapter paths, not real provider access.

### Build 8
The Android movie feed supplies the default movie embed and web resolver. MovieBox web resolution needs a mapped subject ID and a browser-accessible endpoint. The TV route uses the provider's TV path with manually entered season and episode numbers. Numbers are not a verified episode listing. The official Green TV episode list opens YouTube embeds. Use Open in browser if the provider blocks frames. Third-party servers can limit embedding, language, region and playback. The TV app sends selected IDs to the provider on playback. Local ZIP installations must replace the files served by the local web server before the same-origin updater can see a new version.

### Build 9
Home shows Mitti De Baway, up to 24 releases and up to 22 separate picks from the Android discovery snapshot. The snapshot checks Pakistan subscription offers for Hindi audio or known Hindi originals. TV Shows also includes 52 Pakistani series from Android. Episode counts reflect the snapshot. The full movie ID index is searchable, and an index match does not guarantee playback or Hindi audio. The web resolver may return no media. Sanwal Yaar Piya episodes 27 and 28 also have broadcaster video fallback links.

### Build 10
Portrait cards contain the whole image. Episode buttons scroll separately from title and actions. Changing titles closes the previous player. VidQueen links open directly by user choice in a new tab or the current one, since this provider rejects the sandboxed frame. Other embeds remain sandboxed. Direct links do not guarantee provider availability, subtitles or native playback controls.
