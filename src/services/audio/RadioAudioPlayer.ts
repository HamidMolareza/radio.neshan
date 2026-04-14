import type {
  PlaybackState,
  PlayerError,
  Station,
} from "../../types/radio";

const CONNECTION_TIMEOUT_MS = 12_000;
const PROBE_TIMEOUT_MS = 6_000;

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
  private switchingStation = false;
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

  async playStation(station: Station) {
    const audio = this.ensureAudio();

    if (!audio) {
      return;
    }

    this.manualPause = false;
    this.switchingStation = true;
    this.clearConnectionTimeout();

    if (audio.src !== station.streamUrl) {
      audio.src = station.streamUrl;
    }

    audio.load();
    this.updateSnapshot({
      currentStation: station,
      error: null,
      playbackState: "loading",
    });
    this.startConnectionTimeout();

    try {
      await audio.play();
    } catch (error) {
      const classifiedError = await this.classifyPlayError(error, station);
      this.applyError(classifiedError);
    }
  }

  async pause() {
    if (!this.audio) {
      return;
    }

    this.manualPause = true;
    this.switchingStation = false;
    this.clearConnectionTimeout();
    this.audio.pause();
    this.updateSnapshot({
      playbackState: "paused",
    });
  }

  async resume() {
    const audio = this.ensureAudio();
    const station = this.snapshot.currentStation;

    if (!audio || !station) {
      return;
    }

    this.manualPause = false;
    this.clearConnectionTimeout();
    this.updateSnapshot({
      error: null,
      playbackState: "loading",
    });
    this.startConnectionTimeout();

    try {
      await audio.play();
    } catch (error) {
      const classifiedError = await this.classifyPlayError(error, station);
      this.applyError(classifiedError);
    }
  }

  destroy() {
    this.clearConnectionTimeout();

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

  private clearConnectionTimeout() {
    if (this.connectionTimeoutId === null) {
      return;
    }

    window.clearTimeout(this.connectionTimeoutId);
    this.connectionTimeoutId = null;
  }

  private startConnectionTimeout() {
    this.clearConnectionTimeout();

    this.connectionTimeoutId = window.setTimeout(() => {
      const station = this.snapshot.currentStation;

      if (!station || this.manualPause || this.snapshot.playbackState === "playing") {
        return;
      }

      void this.classifyStationFailure(station, {
        canRetry: true,
        code: "timeout",
        message: "Playback failed. Please try again.",
      }).then((playerError) => {
        this.applyError(playerError);
      });
    }, CONNECTION_TIMEOUT_MS);
  }

  private async applyError(playerError: PlayerError) {
    this.clearConnectionTimeout();
    this.switchingStation = false;

    if (this.audio) {
      this.audio.pause();
    }

    this.updateSnapshot({
      error: playerError,
      playbackState: "error",
    });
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
    this.startConnectionTimeout();
  };

  private handleStalled = () => {
    if (!this.snapshot.currentStation || this.manualPause || this.snapshot.playbackState === "error") {
      return;
    }

    this.updateSnapshot({
      playbackState: "loading",
    });
    this.startConnectionTimeout();
  };

  private handleEnded = () => {
    if (!this.snapshot.currentStation) {
      return;
    }

    void this.applyError({
      canRetry: true,
      code: "interrupted",
      message: "Playback failed. Please try again.",
    });
  };

  private handleError = () => {
    const station = this.snapshot.currentStation;
    const mediaError = this.audio?.error;

    if (!station) {
      return;
    }

    const fallback = mapMediaError(mediaError);

    void this.classifyStationFailure(station, fallback).then((playerError) => {
      this.applyError(playerError);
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
