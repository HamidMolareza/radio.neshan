import type { PlaybackState, Station, TrackMetadata } from "../types/radio";

const DEFAULT_ARTWORK: MediaImage[] = [
  {
    src: "/icons/icon-192.png",
    sizes: "192x192",
    type: "image/png",
  },
  {
    src: "/icons/icon-512.png",
    sizes: "512x512",
    type: "image/png",
  },
  {
    src: "/icons/maskable-512.png",
    sizes: "512x512",
    type: "image/png",
  },
];

type MediaSessionOptions = {
  station: Station | null;
  metadata: TrackMetadata;
  playbackState: PlaybackState;
  onNextTrack: (() => void) | null;
  onPause: (() => void) | null;
  onPlay: (() => void) | null;
  onPreviousTrack: (() => void) | null;
};

export function syncMediaSession({
  metadata,
  onNextTrack,
  onPause,
  onPlay,
  onPreviousTrack,
  playbackState,
  station,
}: MediaSessionOptions) {
  const mediaSession = getMediaSession();

  if (!mediaSession) {
    return;
  }

  if (!station) {
    mediaSession.metadata = null;
    mediaSession.playbackState = "none";
    setActionHandler(mediaSession, "play", null);
    setActionHandler(mediaSession, "pause", null);
    setActionHandler(mediaSession, "nexttrack", null);
    setActionHandler(mediaSession, "previoustrack", null);
    return;
  }

  mediaSession.metadata = createMediaMetadata(station, metadata);
  mediaSession.playbackState = mapPlaybackState(playbackState);

  setActionHandler(mediaSession, "play", onPlay);
  setActionHandler(mediaSession, "pause", onPause);
  setActionHandler(mediaSession, "nexttrack", onNextTrack);
  setActionHandler(mediaSession, "previoustrack", onPreviousTrack);
}

export function clearMediaSession() {
  const mediaSession = getMediaSession();

  if (!mediaSession) {
    return;
  }

  mediaSession.metadata = null;
  mediaSession.playbackState = "none";

  setActionHandler(mediaSession, "play", null);
  setActionHandler(mediaSession, "pause", null);
  setActionHandler(mediaSession, "nexttrack", null);
  setActionHandler(mediaSession, "previoustrack", null);
}

function createMediaMetadata(station: Station, metadata: TrackMetadata) {
  if (typeof MediaMetadata === "undefined") {
    return null;
  }

  const artwork = station.artworkUrl
    ? [{ src: station.artworkUrl }, ...DEFAULT_ARTWORK]
    : DEFAULT_ARTWORK;

  return new MediaMetadata({
    album: station.name,
    artist: metadata.artist?.trim() || "Neshan Radio",
    artwork,
    title: metadata.title?.trim() || station.name,
  });
}

function getMediaSession() {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return null;
  }

  return navigator.mediaSession;
}

function mapPlaybackState(playbackState: PlaybackState): MediaSessionPlaybackState {
  if (playbackState === "playing") {
    return "playing";
  }

  if (playbackState === "loading") {
    return "playing";
  }

  return "paused";
}

function setActionHandler(
  mediaSession: MediaSession,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null,
) {
  try {
    mediaSession.setActionHandler(action, handler);
  } catch {
    // Ignore unsupported actions so supported controls still work.
  }
}
