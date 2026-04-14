const APP_CACHE_PREFIX = "neshan-radio-";

export async function syncServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  if (import.meta.env.DEV) {
    await unregisterAppServiceWorkers();
    await clearAppCaches();
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    return registration;
  } catch (error) {
    console.error("Service worker registration failed.", error);
    return null;
  }
}

async function unregisterAppServiceWorkers() {
  const registrations = await navigator.serviceWorker.getRegistrations();

  await Promise.all(
    registrations
      .filter((registration) => registration.active?.scriptURL.endsWith("/sw.js"))
      .map((registration) => registration.unregister()),
  );
}

async function clearAppCaches() {
  if (!("caches" in window)) {
    return;
  }

  const keys = await window.caches.keys();

  await Promise.all(
    keys
      .filter((key) => key.startsWith(APP_CACHE_PREFIX))
      .map((key) => window.caches.delete(key)),
  );
}
