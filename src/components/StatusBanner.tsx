import type { BannerTone } from "../types/radio";

type StatusBannerProps = {
  tone: BannerTone;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function StatusBanner({
  actionLabel,
  message,
  onAction,
  tone,
}: StatusBannerProps) {
  return (
    <div className={`status-banner status-banner--${tone}`}>
      <p className="status-banner__message">{message}</p>

      {actionLabel && onAction ? (
        <button
          className="action-button action-button--secondary"
          type="button"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
