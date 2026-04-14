import { startTransition, useEffect, useRef, useState } from "react";
import { loadStationCatalog } from "../config/stationCatalog";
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

  const selectStation = (station: Station) => {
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

  const togglePlayback = () => {
    const player = playerRef.current;
    const station = selectedStation ?? playerSnapshot.currentStation;

    if (!player || !station) {
      return;
    }

    if (playerSnapshot.currentStation?.id !== station.id) {
      setSelectedStationId(station.id);
      void player.playStation(station);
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

    void player.playStation(station);
  };

  const retryCurrentStation = () => {
    const station = selectedStation ?? playerSnapshot.currentStation;

    if (!station) {
      return;
    }

    setSelectedStationId(station.id);
    setMetadata({});
    setMetadataState("idle");
    setMetadataMessage(null);
    setStationStatuses((currentStatuses) => ({
      ...currentStatuses,
      [station.id]: "unknown",
    }));

    void playerRef.current?.playStation(station);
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
    selectStation,
    selectedStation,
    stationStatuses,
    stations,
    togglePlayback,
  };
}
