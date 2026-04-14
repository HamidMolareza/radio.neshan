import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export type ServiceWorkerRegistrationState =
  | "idle"
  | "registered"
  | "unsupported"
  | "failed";

export type InstallPromptState = {
  canInstall: boolean;
  install: () => Promise<boolean>;
  installed: boolean;
  isIos: boolean;
  isStandalone: boolean;
  registrationState: ServiceWorkerRegistrationState;
};

function getStandaloneState() {
  if (typeof window === "undefined") {
    return false;
  }

  const mediaQueryMatches = window.matchMedia("(display-mode: standalone)").matches;
  const navigatorValue = window.navigator as Navigator & { standalone?: boolean };
  return mediaQueryMatches || navigatorValue.standalone === true;
}

function getIosState() {
  if (typeof window === "undefined") {
    return false;
  }

  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export function useInstallPrompt(): InstallPromptState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(false);
  const [isStandalone, setIsStandalone] = useState(() => getStandaloneState());
  const [registrationState, setRegistrationState] =
    useState<ServiceWorkerRegistrationState>("idle");
  const isIos = getIosState();

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const handleDisplayModeChange = () => {
      setIsStandalone(mediaQuery.matches);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    mediaQuery.addEventListener("change", handleDisplayModeChange);

    if (!("serviceWorker" in navigator)) {
      setRegistrationState("unsupported");
    } else {
      navigator.serviceWorker.ready
        .then(() => {
          setRegistrationState("registered");
        })
        .catch(() => {
          setRegistrationState("failed");
        });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery.removeEventListener("change", handleDisplayModeChange);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) {
      return false;
    }

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === "accepted") {
      setInstalled(true);
    }

    setDeferredPrompt(null);
    return outcome === "accepted";
  };

  return {
    canInstall: Boolean(deferredPrompt) && !installed && !isStandalone,
    install,
    installed,
    isIos,
    isStandalone,
    registrationState,
  };
}
