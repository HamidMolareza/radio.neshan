import type { InstallPromptState } from "../hooks/useInstallPrompt";

type InstallCardProps = {
  installPrompt: InstallPromptState;
};

export function InstallCard({ installPrompt }: InstallCardProps) {
  const { canInstall, install, installed, isIos, isStandalone, registrationState } =
    installPrompt;

  let title = "Install the app";
  let helper =
    "Add Neshan Radio to your home screen for a standalone player shell and faster repeat visits.";
  let buttonLabel = "Install";
  let buttonDisabled = !canInstall;

  if (installed || isStandalone) {
    title = "Installed";
    helper = "The app is already running in standalone mode on this device.";
    buttonLabel = "Installed";
    buttonDisabled = true;
  } else if (isIos) {
    helper =
      "Safari on iPhone and iPad needs manual installation. Use Share, then Add to Home Screen.";
    buttonLabel = "Use Safari menu";
    buttonDisabled = true;
  } else if (registrationState === "unsupported") {
    helper =
      "This browser does not expose the full install flow. The app still works in the browser.";
    buttonLabel = "Unavailable";
    buttonDisabled = true;
  } else if (!canInstall) {
    helper =
      "The install prompt becomes available after the browser confirms the app meets install criteria.";
    buttonLabel = "Preparing";
    buttonDisabled = true;
  }

  return (
    <div className="hero-stat hero-stat--install">
      <span className="hero-stat__title">{title}</span>
      <p className="hero-stat__copy">{helper}</p>
      <button
        className="action-button action-button--primary"
        disabled={buttonDisabled}
        type="button"
        onClick={() => {
          void install();
        }}
      >
        {buttonLabel}
      </button>
    </div>
  );
}
