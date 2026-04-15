import { startTransition, useEffect, useRef, useState } from "react";
import { loadStationCatalog } from "../config/stationCatalog";
import { clearMediaSession, syncMediaSession } from "../lib/mediaSession";
import { getStoredStationId, setStoredStationId } from "../lib/persistence";
import { RadioAudioPlayer, type PlayerSnapshot } from "../services/audio/RadioAudioPlayer";
import { IcyMetadataAdapter } from "../services/metadata/IcyMetadataAdapter";
import { MetadataController } from "../services/metadata/MetadataController";
import type {
  MetadataState,
  Station,
  StationRuntimeStatus,
  TrackMetadata,
} from "../types/radio";

const EMPTY_PLAYER_SNAPSHOT: PlayerSnapshot = {
  currentStation: null,
  error: null,
  playbackState: "idle",
};

function buildStationStatusMap(stations: Station[]) {
  return stations.reduce<Record<string, StationRuntimeStatus>>((accumulator, station) => {
    accumulator[station.id] = "unknown";
    return accumulator;
  }, {});
}

function getEnabledStations(stations: Station[]) {
  return stations.filter((station) => station.enabled);
}

function getCycledStation(
  stations: Station[],
  currentStationId: string | null,
  direction: 1 | -1,
) {
  const enabledStations = getEnabledStations(stations);

  if (enabledStations.length === 0) {
    return null;
  }

  if (!currentStationId) {
    return direction === 1
      ? enabledStations[0]
      : enabledStations[enabledStations.length - 1];
  }

  const currentIndex = enabledStations.findIndex((station) => station.id === currentStationId);

  if (currentIndex === -1) {
    return direction === 1
      ? enabledStations[0]
      : enabledStations[enabledStations.length - 1];
  }

  const nextIndex =
    (currentIndex + direction + enabledStations.length) % enabledStations.length;

  return enabledStations[nextIndex];
}

export function useRadioApp() {
  const [{ issues: catalogIssues, stations }] = useState(() => loadStationCatalog());
  const [selectedStationId, setSelectedStationId] = useState<string | null>(() => {
    const storedStationId = getStoredStationId();

    if (storedStationId && stations.some((station) => station.id === storedStationId)) {
      return storedStationId;
    }

    return stations.find((station) => station.enabled)?.id ?? null;
  });
  const [playerSnapshot, setPlayerSnapshot] = useState<PlayerSnapshot>(
    EMPTY_PLAYER_SNAPSHOT,
  );
  const [stationStatuses, setStationStatuses] = useState<Record<string, StationRuntimeStatus>>(
    () => buildStationStatusMap(stations),
  );
  const [metadata, setMetadata] = useState<TrackMetadata>({});
  const [metadataState, setMetadataState] = useState<MetadataState>("idle");
  const [metadataMessage, setMetadataMessage] = useState<string | null>(null);

  const playerRef = useRef<RadioAudioPlayer | null>(null);
  const metadataControllerRef = useRef<MetadataController | null>(null);

  const selectedStation =
    stations.find((station) => station.id === selectedStationId) ?? null;
  const activeStation = playerSnapshot.currentStation ?? selectedStation;
  const activeMetadataStationId =
    playerSnapshot.playbackState === "loading" || playerSnapshot.playbackState === "playing"
      ? playerSnapshot.currentStation?.id ?? null
      : null;

  useEffect(() => {
    const player = new RadioAudioPlayer();
    const metadataController = new MetadataController([new IcyMetadataAdapter()]);
    const unsubscribe = player.subscribe(setPlayerSnapshot);

    playerRef.current = player;
    metadataControllerRef.current = metadataController;
    setPlayerSnapshot(player.getSnapshot());

    return () => {
      unsubscribe();
      metadataController.disconnect();
      player.destroy();
      playerRef.current = null;
      metadataControllerRef.current = null;
    };
  }, []);

  useEffect(() => clearMediaSession, []);

  useEffect(() => {
    if (!selectedStationId) {
      return;
    }

    setStoredStationId(selectedStationId);
  }, [selectedStationId]);

  useEffect(() => {
    const station = playerSnapshot.currentStation;

    if (!station) {
      return;
    }

    if (playerSnapshot.playbackState === "playing") {
      setStationStatuses((currentStatuses) => ({
        ...currentStatuses,
        [station.id]: "available",
      }));
    }

    if (
      playerSnapshot.playbackState === "error" &&
      playerSnapshot.error?.code === "unavailable"
    ) {
      setStationStatuses((currentStatuses) => ({
        ...currentStatuses,
        [station.id]: "unavailable",
      }));
    }
  }, [playerSnapshot]);

  useEffect(() => {
    const controller = metadataControllerRef.current;

    if (!controller) {
      return;
    }

    if (!activeMetadataStationId) {
      controller.disconnect();
      setMetadata({});
      setMetadataState("idle");
      setMetadataMessage(null);
      return;
    }

    const station = stations.find((candidate) => candidate.id === activeMetadataStationId);

    if (!station) {
      return;
    }

    setMetadata({});
    setMetadataState("loading");
    setMetadataMessage(null);

    void controller.connect(station, {
      onMetadata: (nextMetadata) => {
        startTransition(() => {
          setMetadata(nextMetadata);
          setMetadataState("live");
          setMetadataMessage(null);
        });
      },
      onStateChange: (nextState) => {
        startTransition(() => {
          setMetadataState(nextState);
        });
      },
      onUnavailable: (message) => {
        startTransition(() => {
          setMetadataState("unavailable");
          setMetadataMessage(message);
        });
      },
    });

    return () => {
      controller.disconnect();
    };
  }, [activeMetadataStationId, stations]);

  const activateStation = (station: Station) => {
    const player = playerRef.current;

    setSelectedStationId(station.id);
    setMetadata({});
    setMetadataState("idle");
    setMetadataMessage(null);
    setStationStatuses((currentStatuses) => ({
      ...currentStatuses,
      [station.id]: "unknown",
    }));

    void player?.playStation(station);
  };

  const playAdjacentStation = (direction: 1 | -1) => {
    const nextStation = getCycledStation(
      stations,
      playerSnapshot.currentStation?.id ?? selectedStationId,
      direction,
    );

    if (!nextStation) {
      return;
    }

    activateStation(nextStation);
  };

  useEffect(() => {
    const hasStationNavigation = getEnabledStations(stations).length > 1;

    syncMediaSession({
      metadata,
      onNextTrack: hasStationNavigation ? () => playAdjacentStation(1) : null,
      onPause:
        activeStation &&
        (playerSnapshot.playbackState === "playing" || playerSnapshot.playbackState === "loading")
          ? () => {
              void playerRef.current?.pause();
            }
          : null,
      onPlay: activeStation
        ? () => {
            if (playerSnapshot.playbackState === "paused") {
              void playerRef.current?.resume();
              return;
            }

            if (
              playerSnapshot.playbackState === "playing" ||
              playerSnapshot.playbackState === "loading"
            ) {
              return;
            }

            activateStation(activeStation);
          }
        : null,
      onPreviousTrack: hasStationNavigation ? () => playAdjacentStation(-1) : null,
      playbackState: playerSnapshot.playbackState,
      station: playerSnapshot.currentStation,
    });
  }, [
    activeStation,
    metadata,
    playerSnapshot.currentStation,
    playerSnapshot.playbackState,
    selectedStationId,
    stations,
  ]);

  const togglePlayback = () => {
    const player = playerRef.current;
    const station = selectedStation ?? playerSnapshot.currentStation;

    if (!player || !station) {
      return;
    }

    if (playerSnapshot.currentStation?.id !== station.id) {
      activateStation(station);
      return;
    }

    if (playerSnapshot.playbackState === "playing" || playerSnapshot.playbackState === "loading") {
      void player.pause();
      return;
    }

    if (playerSnapshot.playbackState === "paused") {
      void player.resume();
      return;
    }

    activateStation(station);
  };

  const retryCurrentStation = () => {
    const station = selectedStation ?? playerSnapshot.currentStation;

    if (!station) {
      return;
    }

    activateStation(station);
  };

  return {
    catalogIssues,
    currentStation: playerSnapshot.currentStation,
    metadata,
    metadataMessage,
    metadataState,
    playbackState: playerSnapshot.playbackState,
    playerError: playerSnapshot.error,
    retryCurrentStation,
    selectStation: activateStation,
    selectedStation,
    stationStatuses,
    stations,
    togglePlayback,
  };
}
