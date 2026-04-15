import { useDeferredValue } from "react";
import { CurrentStationCard } from "./components/CurrentStationCard";
import { InstallCard } from "./components/InstallCard";
import { PlaybackControls } from "./components/PlaybackControls";
import { StationList } from "./components/StationList";
import { StatusBanner } from "./components/StatusBanner";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import { useRadioApp } from "./hooks/useRadioApp";

function App() {
  const {
    catalogIssues,
    currentStation,
    metadata,
    metadataMessage,
    metadataState,
    playbackState,
    playerError,
    retryCurrentStation,
    selectStation,
    selectedStation,
    stationStatuses,
    stations,
    togglePlayback,
  } = useRadioApp();
  const installPrompt = useInstallPrompt();

  const deferredMetadata = useDeferredValue(metadata);
  const enabledStations = stations.filter((station) => station.enabled).length;
  const banner = playerError
    ? {
        tone:
          playerError.autoRetrying || playbackState === "loading"
            ? ("info" as const)
            : ("error" as const),
        message: playerError.message,
        actionLabel:
          playerError.autoRetrying || !playerError.canRetry || !selectedStation
            ? undefined
            : "Retry",
        onAction:
          !playerError.autoRetrying && playerError.canRetry && selectedStation
            ? retryCurrentStation
            : undefined,
      }
    : catalogIssues.length > 0
      ? {
          tone: "warning" as const,
          message: `Station catalog loaded with ${catalogIssues.length} issue(s). ${catalogIssues[0]}`,
        }
      : null;

  return (
    <div className="app-shell">
      <div className="background-orb background-orb--left" />
      <div className="background-orb background-orb--right" />

      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Neshan Radio</p>
          <h1>Direct streams, resilient playback, and metadata that degrades cleanly.</h1>
          <p className="hero-text">
            A config-driven React client for the seven discovered Neshan stations,
            built to stay usable even when metadata or individual streams are not.
          </p>
        </div>

        <div className="hero-stats">
          <InstallCard installPrompt={installPrompt} />
          <div className="hero-stat">
            <span className="hero-stat__value">{stations.length}</span>
            <span className="hero-stat__label">Stations in catalog</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat__value">{enabledStations}</span>
            <span className="hero-stat__label">Enabled right now</span>
          </div>
        </div>
      </header>

      {banner ? (
        <StatusBanner
          actionLabel={banner.actionLabel}
          message={banner.message}
          onAction={banner.onAction}
          tone={banner.tone}
        />
      ) : null}

      <main className="layout">
        <section className="panel panel--primary">
          <CurrentStationCard
            metadata={deferredMetadata}
            metadataMessage={metadataMessage}
            metadataState={metadataState}
            playbackState={playbackState}
            station={selectedStation}
          />

          <PlaybackControls
            error={playerError}
            playbackState={playbackState}
            station={selectedStation}
            onPrimaryAction={togglePlayback}
            onRetry={retryCurrentStation}
          />
        </section>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Station Catalog</p>
              <h2>Config-driven lineup</h2>
            </div>
            <p className="section-heading__meta">
              The station lineup can be updated later without redesigning the player.
            </p>
          </div>

          <StationList
            currentStationId={currentStation?.id ?? null}
            playbackState={playbackState}
            selectedStationId={selectedStation?.id ?? null}
            stationStatuses={stationStatuses}
            stations={stations}
            onSelect={selectStation}
          />
        </section>
      </main>
    </div>
  );
}

export default App;
