export type Station = {
  id: string;
  name: string;
  streamUrl: string;
  enabled: boolean;
  order: number;
  artworkUrl?: string;
  notes?: string;
};

export type StationRuntimeStatus = "unknown" | "available" | "unavailable";

export type PlaybackState = "idle" | "loading" | "playing" | "paused" | "error";

export type MetadataState = "idle" | "loading" | "live" | "unavailable";

export type TrackMetadata = {
  title?: string;
  artist?: string;
  raw?: string;
};

export type PlayerErrorCode =
  | "autoplay_blocked"
  | "unavailable"
  | "timeout"
  | "network"
  | "unsupported"
  | "interrupted"
  | "unknown";

export type PlayerError = {
  code: PlayerErrorCode;
  message: string;
  canRetry: boolean;
  autoRetrying?: boolean;
  retryAttempt?: number;
  retryLimit?: number;
};

export type BannerTone = "info" | "warning" | "error";
