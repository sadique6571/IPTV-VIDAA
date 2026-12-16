# IPTV for VIDAA TV

A hosted HTML/CSS/JavaScript port of IPTV's live TV interface for VIDAA. The current app includes the Android repository's built-in live-channel M3U and can load a user's own M3U file or URL.

## Features in this port

- 68 bundled live channels, grouped into General, News, Sports, Kids and Islamic.
- Live TV and Movies & Series views. The Movies & Series view reads VOD groups from an imported M3U playlist; it does not connect to the Android MovieBox catalogue.
- VIDAA remote navigation for arrows, OK, Back, play/pause, stop, red favorite, and channel up/down keys.
- HTML5 playback controls for play/pause, seek on finite-duration VOD, playback speed, mute, volume, fullscreen and external subtitle tracks provided by the playlist.
- Channel search, group filters, logos, favorites and last-channel memory.
- Local VOD resume position and a Continue Watching filter, when browser storage is available.
- A footer capability readout reports the detected browser engine, HLS declaration and Media Source Extensions availability to help identify model-specific playback limits.
- Import an M3U URL or select an M3U file from USB if the TV's file picker exposes the USB drive. A URL must allow browser access (CORS).
- English interface with the Android app's cyan, indigo and purple styling.

## How to run

Serve this folder over HTTP or HTTPS. Opening `index.html` directly with `file://` will not load the bundled M3U in browsers that restrict local fetches.

```sh
python3 -m http.server 8080
```

Open `http://<server-ip>:8080` in a browser on the TV or another device on the same network.

## VIDAA installation

This is a hosted web app, not an Android APK. The official VIDAA guide documents developer testing by registering an HTTP/HTTPS app URL through `hisense://debug`; the TV downloads and opens the app from that URL. USB is not the documented way to install this app. A USB M3U file can be imported as a playlist where the TV file picker supports it. VIDAA store distribution requires developer onboarding and platform approval.

To test from a TV, host this repository over HTTPS, open the TV browser, enter `hisense://debug`, and register the hosted app URL. The debug flow and supported media features vary by model/firmware. Check the VIDAA model and version before relying on a stream format or file picker feature.

## Automatic app updates

Register the stable hosted app URL once. The app checks `version.json` on launch and every 30 minutes and applies a newer build when playback and editing have ended. Use **Check for updates** in the footer to check immediately. Favorites, playlists and watch progress are stored on the same origin and remain intact on refresh.

The host must serve the current release files together at that same URL. A downloaded ZIP served locally will not receive new files unless its server is updated. For each new release, increase the build number in `version.json` and the HTML meta tag, update the version label and asset query strings, then publish the complete folder (manifest last if copying files individually). No TV reinstall is needed for updates at the same hosted URL.

## Media support

Playback uses the VIDAA TV's HTML5 media engine. HLS, codec, subtitle and fullscreen support depend on the TV model and firmware. The app uses direct playlist URLs and does not add credentials, evade access controls, or bypass DRM. Use only playlists and streams you are authorized to access.

## Android feature parity still in progress

The current branch is a baseline port, not a full feature match. The Android MovieBox catalogue/resolver and its signed temporary source flow, live HLS recording and scheduling, downloads/export, Xtream account login, automatic signed feed refresh, cloud sync, Android-specific APK installer, data usage dashboard, diagnostics, channel reordering and detailed settings are not yet implemented here. Some require a trusted server component or APIs that VIDAA's browser may not expose. They need VIDAA-specific designs and verification before this can be called complete.

Playback speed, VOD seeking and resume work only if that TV's HTML5 media engine supports them for the selected source. Audio track selection and per-resolution switching are not exposed consistently by VIDAA browsers. No claim of support across every VIDAA generation is possible without a compatibility matrix and real-device checks; browser and codec capabilities differ by model and firmware.
