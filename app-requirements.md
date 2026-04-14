# Neshan Radio React Client Requirements

## Purpose

Build a React.js client for the Neshan radio streams discovered from the Android APK analysis.

The client should:

- Play Neshan radio stations directly from `https://radio.neshanmap.ir/`
- Show the current station and playback state
- Show live song title and artist updates when available
- Handle stream errors and unavailable stations cleanly
- Allow the station list to be added or updated without code-heavy changes

## Known Technical Findings

- Radio host: `https://radio.neshanmap.ir/`
- Observed direct stream format: `audio/mpeg`
- APK contains radio-related classes under `org.rajman.neshan.radio.*` and `org.rajman.neshan.radioPlayer.*`
- APK strings indicate metadata-related fields such as `streamurl`, `songName`, `artist`, `channel_id`, `AudioInfo(audioUri=...)`
- The app likely uses stream metadata for title and artist updates

## Station Requirements

The initial station catalog must include all 7 discovered stations:

| Display Name | Station ID | Stream URL | Initial Status |
| --- | --- | --- | --- |
| Classic | `classic.station` | `https://radio.neshanmap.ir/classic.station` | Verified live |
| Folk | `folk.station` | `https://radio.neshanmap.ir/folk.station` | Returned 404 during analysis |
| Fusion | `fusion.station` | `https://radio.neshanmap.ir/fusion.station` | Verified live |
| Instrumental | `instrumental.station` | `https://radio.neshanmap.ir/instrumental.station` | Verified live |
| Persian Classic | `persianclassic.station` | `https://radio.neshanmap.ir/persianclassic.station` | Verified live |
| Pop | `pop.station` | `https://radio.neshanmap.ir/pop.station` | Returned 404 during analysis |
| Upbeats | `upbeats.station` | `https://radio.neshanmap.ir/upbeats.station` | Verified live |

Notes:

- The app must treat station availability as dynamic.
- `folk.station` and `pop.station` must remain in the editable catalog even if unavailable.
- Station labels, artwork, sort order, and enabled state must be configurable.

## Functional Requirements

### Playback

- User can start playback for any enabled station.
- Only one station plays at a time.
- User can pause and resume the current stream.
- User can switch stations while another station is playing.
- User can retry a failed station without refreshing the page.
- App should remember the last selected station in local storage.

### Metadata

- App should show:
  - Current song title
  - Current artist
  - Station name
- If metadata is missing, UI should fall back to:
  - `Unknown Title`
  - `Unknown Artist`
- Metadata updates should not interrupt audio playback.
- Metadata extraction should be implemented in an extensible way because the stream may expose:
  - ICY metadata
  - custom side-channel metadata
  - no metadata at all

### Station Management

- Station list must come from a configurable source, not hardcoded JSX only.
- The preferred first version is a local JSON or TypeScript config file with this shape:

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

- The design should allow later migration to a backend-managed station list.
- Admin editing UI is optional for the first version, but the data model must support it.

### Error Handling

- App must handle:
  - stream URL returning `404`
  - network timeout
  - browser autoplay restrictions
  - metadata parse failure
  - stream interruption after playback has started
  - unsupported browser audio behavior
- Error messages must be user-readable and specific.
- Suggested messages:
  - `This station is currently unavailable.`
  - `Playback failed. Please try again.`
  - `Metadata is temporarily unavailable.`
  - `Your browser blocked autoplay. Press play to start.`
- UI must not crash if metadata or station config is malformed.

## UI Requirements

### Core Screens and Components

- Main radio player page
- Station list
- Current station card
- Playback controls
- Song metadata area
- Status / error banner

### Interaction Requirements

- Clicking a station starts playback immediately
- Current station is visually highlighted
- Pause and play controls are always visible
- Loading state is shown while connecting to a stream
- If a station is unavailable, it should still be visible but marked as unavailable after failure

### Animation Requirements

Keep animation simple and deliberate:

- Animated equalizer bars or pulse while audio is playing
- Smooth station selection transition
- Soft fade/slide for metadata changes
- Avoid excessive motion and avoid heavy canvas work for the first version

Suggested implementation:

- CSS animations or Framer Motion
- Prefer lightweight animation over complex timeline systems

## Technical Requirements

### Frontend Stack

- React.js
- TypeScript
- Vite or Next.js App Router are both acceptable
- A small state layer is enough; do not introduce heavy architecture unless needed

Suggested libraries:

- `howler` or plain HTMLAudioElement for first version
- `framer-motion` for simple UI motion
- `zod` for station config validation

### Audio / Metadata Strategy

The first implementation should support direct MP3 streaming.

Recommended approach:

1. Use HTML audio playback for direct stream URLs.
2. Keep playback logic behind a small service abstraction.
3. Add a metadata adapter interface so ICY parsing or backend-assisted metadata can be added later.

Example abstraction:

```ts
type PlaybackState = "idle" | "loading" | "playing" | "paused" | "error";

type TrackMetadata = {
  title?: string;
  artist?: string;
  raw?: string;
};
```

## Non-Functional Requirements

- Fast initial load
- Mobile-friendly layout
- Desktop-friendly layout
- No requirement for authentication in v1
- No requirement for SSR-specific streaming behavior
- Codebase should be clean enough to reuse later in Electron or Tauri

## Open Technical Unknowns

- Exact metadata mechanism is not fully confirmed from APK-only analysis
- Some stations may be inactive or environment-dependent
- The Android app may have an internal metadata side-channel beyond the raw MP3 stream

Because of that, the frontend should be built with:

- direct stream playback as the baseline
- metadata support as pluggable behavior
- station catalog as editable configuration

## Deliverables

- React app with playable station list
- Config-driven station catalog
- Metadata area with fallback values
- Clear error handling
- Lightweight playback animation
- Local persistence of last station

