import type {
  PlaybackState,
  PlayerError,
  Station,
} from "../../types/radio";

const CONNECTION_TIMEOUT_MS = 12_000;
const PROBE_TIMEOUT_MS = 6_000;
const AUTO_RETRY_DELAYS_MS = [1_500, 3_000, 5_000] as const;
const MAX_AUTO_RETRY_ATTEMPTS = AUTO_RETRY_DELAYS_MS.length;
const RECOVERABLE_ERROR_CODES = new Set(["timeout", "network", "interrupted", "unknown"]);

export type PlayerSnapshot = {
  currentStation: Station | null;
  error: PlayerError | null;
  playbackState: PlaybackState;
};

type PlayerListener = (snapshot: PlayerSnapshot) => void;

const FALLBACK_PLAYBACK_ERROR: PlayerError = {
  canRetry: true,
  code: "unknown",
  message: "Playback failed. Please try again.",
};

const UNSUPPORTED_AUDIO_ERROR: PlayerError = {
  canRetry: false,
  code: "unsupported",
  message: "Playback failed. Please try again.",
};

export class RadioAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private connectionTimeoutId: number | null = null;
  private listeners = new Set<PlayerListener>();
  private manualPause = false;
  private retryAttempt = 0;
  private retryTimeoutId: number | null = null;
  private sessionId = 0;
  private switchingStation = false;
  private wasPlayingCurrentStation = false;
  private snapshot: PlayerSnapshot = {
    currentStation: null,
    error: null,
    playbackState: "idle",
  };

  subscribe(listener: PlayerListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot() {
    return this.snapshot;
  }

  async playStation(station: Station, options?: { autoRetry?: boolean }) {
    const audio = this.ensureAudio();
    const isAutoRetry = options?.autoRetry ?? false;

    if (!audio) {
      return;
    }

    const attemptSessionId = this.beginSession();
    this.manualPause = false;
    this.switchingStation = true;
    this.clearConnectionTimeout();
    this.clearRetryTimeout();

    if (!isAutoRetry) {
      this.retryAttempt = 0;
      this.wasPlayingCurrentStation = false;
    }

    if (audio.src !== station.streamUrl) {
      audio.src = station.streamUrl;
    }

    audio.load();
    this.updateSnapshot({
      currentStation: station,
      error: null,
      playbackState: "loading",
    });
    this.startConnectionTimeout(attemptSessionId);

    try {
      await audio.play();
    } catch (error) {
      if (attemptSessionId !== this.sessionId) {
        return;
      }

      const classifiedError = await this.classifyPlayError(error, station);

      if (attemptSessionId !== this.sessionId) {
        return;
      }

      this.handleFailure(station, classifiedError, attemptSessionId);
    }
  }

  async pause() {
    if (!this.audio) {
      return;
    }

    this.beginSession();
    this.manualPause = true;
    this.switchingStation = false;
    this.clearConnectionTimeout();
    this.clearRetryTimeout();
    this.retryAttempt = 0;
    this.audio.pause();
    this.updateSnapshot({
      error: null,
      playbackState: "paused",
    });
  }

  async resume() {
    const audio = this.ensureAudio();
    const station = this.snapshot.currentStation;

    if (!audio || !station) {
      return;
    }

    const attemptSessionId = this.beginSession();
    this.manualPause = false;
    this.clearConnectionTimeout();
    this.clearRetryTimeout();
    this.retryAttempt = 0;
    this.updateSnapshot({
      error: null,
      playbackState: "loading",
    });
    this.startConnectionTimeout(attemptSessionId);

    try {
      await audio.play();
    } catch (error) {
      if (attemptSessionId !== this.sessionId) {
        return;
      }

      const classifiedError = await this.classifyPlayError(error, station);

      if (attemptSessionId !== this.sessionId) {
        return;
      }

      this.handleFailure(station, classifiedError, attemptSessionId);
    }
  }

  destroy() {
    this.beginSession();
    this.clearConnectionTimeout();
    this.clearRetryTimeout();

    if (!this.audio) {
      return;
    }

    this.audio.pause();
    this.audio.src = "";
    this.unbindAudioEvents(this.audio);
    this.audio = null;
  }

  private ensureAudio() {
    if (typeof Audio === "undefined") {
      this.updateSnapshot({
        error: UNSUPPORTED_AUDIO_ERROR,
        playbackState: "error",
      });
      return null;
    }

    if (this.audio) {
      return this.audio;
    }

    const audio = new Audio();
    audio.autoplay = false;
    audio.crossOrigin = "anonymous";
    audio.preload = "none";
    if (audio.canPlayType("audio/mpeg") === "") {
      this.updateSnapshot({
        error: UNSUPPORTED_AUDIO_ERROR,
        playbackState: "error",
      });
      return null;
    }

    this.bindAudioEvents(audio);
    this.audio = audio;

    return audio;
  }

  private bindAudioEvents(audio: HTMLAudioElement) {
    audio.addEventListener("ended", this.handleEnded);
    audio.addEventListener("error", this.handleError);
    audio.addEventListener("loadstart", this.handleLoadStart);
    audio.addEventListener("pause", this.handlePause);
    audio.addEventListener("playing", this.handlePlaying);
    audio.addEventListener("stalled", this.handleStalled);
    audio.addEventListener("waiting", this.handleWaiting);
  }

  private unbindAudioEvents(audio: HTMLAudioElement) {
    audio.removeEventListener("ended", this.handleEnded);
    audio.removeEventListener("error", this.handleError);
    audio.removeEventListener("loadstart", this.handleLoadStart);
    audio.removeEventListener("pause", this.handlePause);
    audio.removeEventListener("playing", this.handlePlaying);
    audio.removeEventListener("stalled", this.handleStalled);
    audio.removeEventListener("waiting", this.handleWaiting);
  }

  private updateSnapshot(nextSnapshot: Partial<PlayerSnapshot>) {
    this.snapshot = {
      ...this.snapshot,
      ...nextSnapshot,
    };

    this.listeners.forEach((listener) => listener(this.snapshot));
  }

  private beginSession() {
    this.sessionId += 1;
    return this.sessionId;
  }

  private clearConnectionTimeout() {
    if (this.connectionTimeoutId === null) {
      return;
    }

    window.clearTimeout(this.connectionTimeoutId);
    this.connectionTimeoutId = null;
  }

  private clearRetryTimeout() {
    if (this.retryTimeoutId === null) {
      return;
    }

    window.clearTimeout(this.retryTimeoutId);
    this.retryTimeoutId = null;
  }

  private startConnectionTimeout(attemptSessionId: number) {
    this.clearConnectionTimeout();

    this.connectionTimeoutId = window.setTimeout(() => {
      const station = this.snapshot.currentStation;

      if (
        !station ||
        this.manualPause ||
        attemptSessionId !== this.sessionId ||
        this.snapshot.playbackState === "playing"
      ) {
        return;
      }

      void this.classifyStationFailure(station, {
        canRetry: true,
        code: "timeout",
        message: "Playback failed. Please try again.",
      }).then((playerError) => {
        if (attemptSessionId !== this.sessionId) {
          return;
        }

        this.handleFailure(station, playerError, attemptSessionId);
      });
    }, CONNECTION_TIMEOUT_MS);
  }

  private applyError(playerError: PlayerError) {
    this.clearConnectionTimeout();
    this.clearRetryTimeout();
    this.switchingStation = false;

    if (this.audio) {
      this.audio.pause();
    }

    this.updateSnapshot({
      error: playerError,
      playbackState: "error",
    });
  }

  private handleFailure(station: Station, playerError: PlayerError, attemptSessionId: number) {
    if (attemptSessionId !== this.sessionId) {
      return;
    }

    if (this.shouldAutoRetry(playerError, station)) {
      this.scheduleRetry(station, playerError);
      return;
    }

    const finalError =
      this.retryAttempt > 0 && RECOVERABLE_ERROR_CODES.has(playerError.code)
        ? {
            ...playerError,
            autoRetrying: false,
            message: "Connection lost. Please try again.",
            retryAttempt: this.retryAttempt,
            retryLimit: MAX_AUTO_RETRY_ATTEMPTS,
          }
        : playerError;

    this.retryAttempt = 0;
    this.applyError(finalError);
  }

  private shouldAutoRetry(playerError: PlayerError, station: Station) {
    if (
      !RECOVERABLE_ERROR_CODES.has(playerError.code) ||
      this.manualPause ||
      this.snapshot.currentStation?.id !== station.id ||
      this.retryAttempt >= MAX_AUTO_RETRY_ATTEMPTS
    ) {
      return false;
    }

    return this.wasPlayingCurrentStation || this.retryAttempt > 0;
  }

  private scheduleRetry(station: Station, playerError: PlayerError) {
    const nextAttempt = this.retryAttempt + 1;
    const retryDelayMs =
      AUTO_RETRY_DELAYS_MS[Math.min(nextAttempt - 1, AUTO_RETRY_DELAYS_MS.length - 1)];

    this.clearConnectionTimeout();
    this.clearRetryTimeout();
    this.switchingStation = true;
    this.retryAttempt = nextAttempt;

    if (this.audio) {
      this.audio.pause();
    }

    this.updateSnapshot({
      currentStation: station,
      error: {
        ...playerError,
        autoRetrying: true,
        message: `Connection lost. Reconnecting automatically (${nextAttempt}/${MAX_AUTO_RETRY_ATTEMPTS})…`,
        retryAttempt: nextAttempt,
        retryLimit: MAX_AUTO_RETRY_ATTEMPTS,
      },
      playbackState: "loading",
    });

    this.retryTimeoutId = window.setTimeout(() => {
      if (this.manualPause || this.snapshot.currentStation?.id !== station.id) {
        return;
      }

      void this.playStation(station, { autoRetry: true });
    }, retryDelayMs);
  }

  private async classifyPlayError(error: unknown, station: Station) {
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      return {
        canRetry: true,
        code: "autoplay_blocked",
        message: "Your browser blocked autoplay. Press play to start.",
      } satisfies PlayerError;
    }

    if (error instanceof DOMException && error.name === "NotSupportedError") {
      return UNSUPPORTED_AUDIO_ERROR;
    }

    return this.classifyStationFailure(station, FALLBACK_PLAYBACK_ERROR);
  }

  private async classifyStationFailure(station: Station, fallback: PlayerError) {
    const probeStatus = await probeStreamStatus(station.streamUrl);

    if (probeStatus === 404) {
      return {
        canRetry: true,
        code: "unavailable",
        message: "This station is currently unavailable.",
      } satisfies PlayerError;
    }

    if (probeStatus === 0) {
      return {
        canRetry: true,
        code: "network",
        message: "Playback failed. Please try again.",
      } satisfies PlayerError;
    }

    return fallback;
  }

  private handleLoadStart = () => {
    if (!this.snapshot.currentStation || this.manualPause) {
      return;
    }

    this.updateSnapshot({
      error: null,
      playbackState: "loading",
    });
  };

  private handlePlaying = () => {
    this.switchingStation = false;
    this.clearConnectionTimeout();
    this.clearRetryTimeout();
    this.retryAttempt = 0;
    this.wasPlayingCurrentStation = true;
    this.updateSnapshot({
      error: null,
      playbackState: "playing",
    });
  };

  private handlePause = () => {
    if (!this.snapshot.currentStation || this.snapshot.playbackState === "error" || this.switchingStation) {
      return;
    }

    this.updateSnapshot({
      playbackState: "paused",
    });
  };

  private handleWaiting = () => {
    if (!this.snapshot.currentStation || this.manualPause || this.snapshot.playbackState === "error") {
      return;
    }

    this.updateSnapshot({
      playbackState: "loading",
    });
    this.startConnectionTimeout(this.sessionId);
  };

  private handleStalled = () => {
    if (!this.snapshot.currentStation || this.manualPause || this.snapshot.playbackState === "error") {
      return;
    }

    this.updateSnapshot({
      playbackState: "loading",
    });
    this.startConnectionTimeout(this.sessionId);
  };

  private handleEnded = () => {
    const station = this.snapshot.currentStation;

    if (!station) {
      return;
    }

    this.handleFailure(station, {
      canRetry: true,
      code: "interrupted",
      message: "Playback failed. Please try again.",
    }, this.sessionId);
  };

  private handleError = () => {
    const station = this.snapshot.currentStation;
    const mediaError = this.audio?.error;
    const attemptSessionId = this.sessionId;

    if (!station) {
      return;
    }

    const fallback = mapMediaError(mediaError);

    void this.classifyStationFailure(station, fallback).then((playerError) => {
      if (attemptSessionId !== this.sessionId) {
        return;
      }

      this.handleFailure(station, playerError, attemptSessionId);
    });
  };
}

function mapMediaError(mediaError: MediaError | null | undefined): PlayerError {
  switch (mediaError?.code) {
    case 1:
      return {
        canRetry: true,
        code: "interrupted",
        message: "Playback failed. Please try again.",
      };
    case 2:
      return {
        canRetry: true,
        code: "network",
        message: "Playback failed. Please try again.",
      };
    case 4:
      return UNSUPPORTED_AUDIO_ERROR;
    default:
      return FALLBACK_PLAYBACK_ERROR;
  }
}

async function probeStreamStatus(streamUrl: string) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const response = await fetch(streamUrl, {
      cache: "no-store",
      method: "GET",
      signal: controller.signal,
    });

    void response.body?.cancel().catch(() => undefined);
    return response.status;
  } catch {
    return 0;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
