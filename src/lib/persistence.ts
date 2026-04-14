const LAST_STATION_STORAGE_KEY = "neshan-radio:last-station-id";

export function getStoredStationId() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage.getItem(LAST_STATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredStationId(stationId: string) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(LAST_STATION_STORAGE_KEY, stationId);
  } catch {
    // Ignore storage failures so playback is unaffected.
  }
}
