import { motion } from "framer-motion";
import type {
  PlaybackState,
  Station,
  StationRuntimeStatus,
} from "../types/radio";

type StationListProps = {
  stations: Station[];
  selectedStationId: string | null;
  currentStationId: string | null;
  playbackState: PlaybackState;
  stationStatuses: Record<string, StationRuntimeStatus>;
  onSelect: (station: Station) => void;
};

export function StationList({
  currentStationId,
  playbackState,
  selectedStationId,
  stationStatuses,
  stations,
  onSelect,
}: StationListProps) {
  return (
    <ul className="station-grid">
      {stations.map((station, index) => {
        const runtimeStatus = stationStatuses[station.id] ?? "unknown";
        const isCurrent = currentStationId === station.id;
        const isSelected = selectedStationId === station.id;
        const badge = resolveStationBadge(station, runtimeStatus, isCurrent, playbackState);

        return (
          <motion.li
            key={station.id}
            animate={{ opacity: 1, y: 0 }}
            initial={{ opacity: 0, y: 18 }}
            transition={{ delay: index * 0.04, duration: 0.28 }}
          >
            <button
              className={`station-card ${isCurrent ? "is-current" : ""} ${isSelected ? "is-selected" : ""}`}
              disabled={!station.enabled}
              type="button"
              onClick={() => onSelect(station)}
            >
              <div className="station-card__top">
                <div className="station-card__heading">
                  <h3 className="station-card__title">{station.name}</h3>
                  <p className="station-card__path">/{station.id}</p>
                </div>

                <span className={`status-pill station-card__badge status-pill--${badge.tone}`}>
                  {badge.label}
                </span>
              </div>

              <div className="station-card__body">
                <p className="station-note">
                  {runtimeStatus === "unavailable"
                    ? "Currently unavailable."
                    : isCurrent && playbackState === "playing"
                      ? "Now playing."
                      : "Ready to play."}
                </p>
              </div>
            </button>
          </motion.li>
        );
      })}
    </ul>
  );
}

function resolveStationBadge(
  station: Station,
  runtimeStatus: StationRuntimeStatus,
  isCurrent: boolean,
  playbackState: PlaybackState,
) {
  if (!station.enabled) {
    return { label: "Disabled", tone: "idle" as const };
  }

  if (isCurrent && playbackState === "playing") {
    return { label: "Playing", tone: "playing" as const };
  }

  if (isCurrent && playbackState === "loading") {
    return { label: "Connecting", tone: "loading" as const };
  }

  if (runtimeStatus === "unavailable") {
    return { label: "Unavailable", tone: "unavailable" as const };
  }

  if (runtimeStatus === "available") {
    return { label: "Ready", tone: "available" as const };
  }

  return { label: "Tap to play", tone: "unknown" as const };
}
