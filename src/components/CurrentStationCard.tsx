import { AnimatePresence, motion } from "framer-motion";
import { getMetadataDisplay } from "../lib/metadata";
import type { MetadataState, PlaybackState, Station, TrackMetadata } from "../types/radio";

type CurrentStationCardProps = {
  station: Station | null;
  playbackState: PlaybackState;
  metadata: TrackMetadata;
  metadataState: MetadataState;
  metadataMessage: string | null;
};

const STATE_LABELS: Record<PlaybackState, string> = {
  error: "Playback error",
  idle: "Idle",
  loading: "Connecting",
  paused: "Paused",
  playing: "Live",
};

export function CurrentStationCard({
  station,
  playbackState,
  metadata,
  metadataMessage,
  metadataState,
}: CurrentStationCardProps) {
  const displayMetadata = getMetadataDisplay(metadata);

  return (
    <div className="current-station">
      <div className="current-station__hero">
        <div className="station-art">
          <div className="station-art__monogram">
            {station ? station.name.slice(0, 2) : "NR"}
          </div>
        </div>

        <div>
          <div className="current-station__header">
            <div>
              <p className="eyebrow">Current Station</p>
              <h2 className="current-station__title">
                {station ? station.name : "Choose a station"}
              </h2>
              <p className="current-station__subtitle">
                {station
                  ? "Only one stream plays at a time. Click another station to switch instantly."
                  : "Select a station from the catalog to start streaming."}
              </p>
            </div>

            <span className={`status-pill status-pill--${playbackState}`}>
              {STATE_LABELS[playbackState]}
            </span>
          </div>
        </div>
      </div>

      <div className="metadata-card">
        <div className="metadata-card__label">
          <h3>Now Playing</h3>
          <div className={`equalizer ${playbackState === "playing" ? "is-active" : ""}`}>
            <span className="equalizer-bar" />
            <span className="equalizer-bar" />
            <span className="equalizer-bar" />
            <span className="equalizer-bar" />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${displayMetadata.title}:${displayMetadata.artist}`}
            animate={{ opacity: 1, y: 0 }}
            className="metadata-card__track"
            exit={{ opacity: 0, y: -8 }}
            initial={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
          >
            <h4>{displayMetadata.title}</h4>
            <p>{displayMetadata.artist}</p>
            {metadata.raw ? <p className="metadata-card__raw">Raw: {metadata.raw}</p> : null}
          </motion.div>
        </AnimatePresence>

        {metadataState === "loading" ? (
          <p className="metadata-note">Looking for live metadata…</p>
        ) : null}

        {metadataState === "unavailable" && metadataMessage ? (
          <p className="metadata-note">{metadataMessage}</p>
        ) : null}
      </div>
    </div>
  );
}
