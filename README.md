# IPTV for VIDAA TV

This repository ports the live TV experience from [IPTV](https://github.com/sadique6571/IPTV) to a VIDAA hosted web app. It uses HTML, CSS and JavaScript because VIDAA's documented hosted-app route runs web applications in its TV web framework.

## Current features

- 68 bundled live channels, grouped into General, News, Sports, Kids and Islamic.
- Full-screen player layout with live channel changes, play/pause, stop, mute, volume and fullscreen controls.
- Remote navigation using arrow keys, OK, Back, play/pause, stop and channel up/down key codes.
- Search, category filtering, channel logos, favorites and last-channel memory.
- English UI with the same cyan, indigo and purple look as the Android TV app.
- No build step or install package is required; the app is static and can be hosted over HTTPS.

## Run locally

Serve this folder from an HTTP server. Opening `index.html` directly with `file://` will not load the M3U file in browsers that restrict local fetches.

```sh
python3 -m http.server 8080
```

Then open `http://<server-ip>:8080` on the TV browser or a desktop browser.

## Install for VIDAA development

The official VIDAA web-app guide documents temporary hosted-app installation through `hisense://debug`: enter an app name and the HTTPS URL. On a compatible development TV, the app can also be tested from the TV browser using its hosted URL. Store distribution and pre-installation require VIDAA's developer onboarding and cooperation process.

Use HTTPS for the hosted app and stream URLs. The bundled channel list is the same built-in M3U from the Android repository. Availability depends on each upstream stream, device firmware, network access and region. The current player relies on the TV's HTML5 media implementation; HLS and codec support vary by VIDAA model and firmware. It does not try to bypass provider restrictions or DRM.

## Scope and next porting steps

This first VIDAA port covers Live TV. The Android app's MovieBox catalogue/resolver, downloads, recordings, settings sync, update installer and Android-only features are not included. Those need VIDAA-compatible implementations and on-device testing before being described as supported.

## Files

- `index.html` — TV layout and accessible controls.
- `styles.css` — 720p-first responsive TV styling.
- `app.js` — M3U loading, remote navigation, channel filtering, favorites and HTML5 playback.
- `channels.m3u` — bundled live channel catalogue from the Android IPTV repository.
