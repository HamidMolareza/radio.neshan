# Neshan Radio

A Vite + React + TypeScript client for the Neshan radio stations listed in [app-requirements.md](./app-requirements.md).

## Run

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Notes

- Playback uses `HTMLAudioElement` with direct MP3 stream URLs.
- The station list is config-driven from [`src/config/stations.json`](./src/config/stations.json).
- Metadata is implemented behind an adapter layer. The first adapter attempts ICY parsing.
- During local development, Vite proxies `"/__radio_proxy/*"` to `https://radio.neshanmap.ir/*` so browser-side metadata probing has a better chance of reading ICY headers.
- If live metadata is not available, the UI falls back to `Unknown Title` and `Unknown Artist` without interrupting playback.
- The app is configured as an installable PWA with a manifest, service worker, offline shell caching, and an in-app install prompt when supported.
