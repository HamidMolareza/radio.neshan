import type { PlaybackState, PlayerError, Station } from "../types/radio";

type PlaybackControlsProps = {
  station: Station | null;
  playbackState: PlaybackState;
  error: PlayerError | null;
  onPrimaryAction: () => void;
  onRetry: () => void;
};

export function PlaybackControls({
  error,
  playbackState,
  station,
  onPrimaryAction,
  onRetry,
}: PlaybackControlsProps) {
  const primaryLabel = station
    ? playbackState === "playing" || playbackState === "loading"
      ? "Pause"
      : "Play"
    : "Select a station";

  return (
    <div className="control-strip">
      <div className="control-strip__buttons">
        <button
          className="action-button action-button--primary"
          disabled={!station}
          type="button"
          onClick={onPrimaryAction}
        >
          {primaryLabel}
        </button>

        <button
          className="action-button action-button--secondary"
          disabled={!station}
          type="button"
          onClick={onRetry}
        >
          Retry stream
        </button>
      </div>

      <p className="control-strip__helper">
        {station
          ? error?.autoRetrying
            ? "The stream dropped and the player is trying to reconnect automatically. You can pause to stop or retry manually."
            : error
            ? "Retry keeps the current station selected and retries the live stream without reloading the page."
            : "Click a station to switch immediately, or use play and pause to control the current stream."
          : "Choose a station first. The last selected station is remembered locally."}
      </p>
    </div>
  );
}
