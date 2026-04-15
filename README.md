# Neshan Radio

Neshan Radio is a Vite + React + TypeScript client for the public Neshan radio streams discovered from APK analysis. It focuses on direct stream playback, resilient behavior when streams drop or metadata is missing, and a station catalog that stays easy to maintain.

The app is also packaged as an installable PWA and can be served locally with Docker.

## Highlights

- Direct playback for the current Neshan radio station catalog
- Config-driven station list with validation through `zod`
- Automatic retry for recoverable stream interruptions
- Clear user-facing playback and availability errors
- Live metadata support through an adapter layer with clean fallback values
- Last selected station persisted in local storage
- Installable PWA with offline app-shell caching
- Static Docker deployment with nginx and health checks

## Current Station Catalog

The initial catalog includes these stations:

- `Classic`
- `Folk`
- `Fusion`
- `Instrumental`
- `Persian Classic`
- `Pop`
- `Upbeats`

The catalog is stored in [src/config/stations.json](./src/config/stations.json). Stations can remain in the list even if the upstream stream is temporarily unavailable.

## Stack

- React 18
- TypeScript
- Vite 5
- Framer Motion
- Zod
- Plain `HTMLAudioElement` for audio playback

## Getting Started

### Prerequisites

- A recent Node.js LTS release
- npm

### Install

```bash
npm install
```

### Run the Dev Server

```bash
npm run dev
```

Vite is configured with `host: true`, so the app is reachable from your local network while developing.

### Production Build

```bash
npm run build
```

### Preview the Production Build

```bash
npm run preview
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and build the production bundle |
| `npm run preview` | Serve the built app locally for preview |

## Docker

This project uses a runtime-only Docker image. The container serves the already-built `dist/` output with nginx.

### Build and Run

```bash
npm run build
docker compose up --build
```

The app will be available at `http://localhost:8080`.

### Run on Another Port

```bash
RADIO_NESHAN_PORT=8081 docker compose up --build
```

### Stop the Stack

```bash
docker compose down
```

### Docker Notes

- The Docker image does not run `npm install` or `npm run build` inside the container.
- Rebuild `dist/` after frontend changes before rebuilding the image.
- The Compose service includes an HTTP health check on port `8080`.

## PWA Behavior

- The production build registers `public/sw.js` and serves `public/manifest.webmanifest`.
- The app shell is cached for offline startup.
- Live radio streams still require network access.
- In development, the app unregisters its production service worker and clears app caches to avoid stale assets interfering with Vite.

To install the app, open a production build in a supported browser and use the browser install prompt or the in-app install UI.

## Configuration

### Station Catalog

Station data lives in [src/config/stations.json](./src/config/stations.json) and is validated by [src/config/stationCatalog.ts](./src/config/stationCatalog.ts).

Each station supports this shape:

```ts
type Station = {
  id: string;
  name: string;
  streamUrl: string;
  enabled: boolean;
  order: number;
  artworkUrl?: string;
  notes?: string;
};
```

This keeps the lineup editable without changing JSX or player logic.

## Streaming and Metadata Notes

- Audio playback uses direct MP3 stream URLs with `HTMLAudioElement`.
- Only one station plays at a time.
- Recoverable stream failures are retried automatically with backoff.
- Metadata is handled through an adapter layer. The first adapter attempts ICY metadata parsing.
- If metadata is unavailable, the UI falls back to `Unknown Title` and `Unknown Artist`.
- Metadata failures do not stop audio playback.

### Dev Proxy

During development, Vite proxies `"/__radio_proxy/*"` to `https://radio.neshanmap.ir/*`. This improves the chance of reading ICY metadata headers from the browser in dev mode.

### Cross-Origin Note

Audio playback and metadata do not have the same browser constraints:

- Stream playback can work cross-origin through the browser audio element.
- Browser-side metadata fetching depends on the upstream server exposing readable metadata.
- In production, playback may still work even when metadata is unavailable because of upstream CORS or stream behavior.

## Project Structure

- [src/App.tsx](./src/App.tsx): top-level page composition
- [src/hooks/useRadioApp.ts](./src/hooks/useRadioApp.ts): main app state and player coordination
- [src/services/audio/RadioAudioPlayer.ts](./src/services/audio/RadioAudioPlayer.ts): playback lifecycle, classification, and retry logic
- [src/services/metadata](./src/services/metadata): metadata controller and ICY adapter
- [src/config/stations.json](./src/config/stations.json): editable station catalog
- [src/lib/pwa.ts](./src/lib/pwa.ts): service worker registration and dev cleanup
- [public/sw.js](./public/sw.js): app-shell service worker
- [Dockerfile](./Dockerfile), [docker-compose.yml](./docker-compose.yml), [nginx.conf](./nginx.conf): container deployment

## Troubleshooting

### Playback Does Not Start

- Some browsers block autoplay until the user interacts with the page.
- Press `Play` or select a station again after interacting with the UI.

### A Station Fails Mid-Playback

- The player automatically retries recoverable interruptions.
- If recovery fails, use `Retry stream` to reconnect manually.

### A Station Shows as Unavailable

- The station stays in the catalog by design.
- Upstream availability can change over time, so retrying later may work.

### Metadata Is Missing

- This does not block playback.
- The app falls back to `Unknown Title` and `Unknown Artist`.
- Production metadata visibility depends on what the upstream stream exposes to the browser.

### Docker Serves an Older Build

- Re-run `npm run build`.
- Then rebuild the image with `docker compose up --build`.

## Verification

The main built-in verification command is:

```bash
npm run build
```

There is no dedicated automated test suite configured yet.
