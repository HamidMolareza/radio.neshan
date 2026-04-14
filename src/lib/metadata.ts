import type { TrackMetadata } from "../types/radio";

export const UNKNOWN_TITLE = "Unknown Title";
export const UNKNOWN_ARTIST = "Unknown Artist";

export function parseTrackMetadata(rawValue: string): TrackMetadata {
  const normalized = rawValue.trim();

  if (!normalized) {
    return {};
  }

  const parts = normalized.split(/\s[-–—]\s/, 2);

  if (parts.length === 2 && parts[0] && parts[1]) {
    return {
      artist: parts[0].trim(),
      raw: normalized,
      title: parts[1].trim(),
    };
  }

  return {
    raw: normalized,
    title: normalized,
  };
}

export function getMetadataDisplay(metadata: TrackMetadata) {
  return {
    artist: metadata.artist?.trim() || UNKNOWN_ARTIST,
    title: metadata.title?.trim() || UNKNOWN_TITLE,
  };
}
