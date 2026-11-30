// The small control at the top of the bell panel: enable browser notifications, or switch them off and on.
import { useBrowserNotificationSettings } from "../lib/useBrowserNotificationSettings";

export function BrowserNotificationControl() {
  const { permission, isOn, enable, turnOn, turnOff, sendTest } = useBrowserNotificationSettings();

  if (permission === "unsupported") {
    return null;
  }

  if (permission === "default") {
    return (
      <div className="mb-1 rounded-xl bg-surface-2 p-3 text-sm" data-testid="notification-control">
        <p className="font-medium text-ink">Get alerts in your browser</p>
        <p className="mt-0.5 text-xs text-ink-3">Leave decisions, document requests and new messages pop up even when this tab is in the background.</p>
        <button type="button" onClick={() => void enable()} className="btn btn-sm btn-primary mt-2">
          Enable notifications
        </button>
      </div>
    );
  }

  if (permission === "denied") {
    return (
      <p className="mb-1 rounded-xl bg-surface-2 p-3 text-xs text-ink-3" data-testid="notification-control">
        Browser notifications are blocked for this site. To get alerts, allow notifications in your browser's site settings (the lock icon next to the address), then reload the page.
      </p>
    );
  }

  return (
    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-xs text-ink-2" data-testid="notification-control">
      <span>{isOn ? "Browser notifications are on." : "Browser notifications are off."}</span>
      <span className="flex items-center gap-2">
        {isOn && (
          <button type="button" onClick={sendTest} className="underline hover:text-ink">
            Send a test
          </button>
        )}
        <button type="button" onClick={isOn ? turnOff : turnOn} className="underline hover:text-ink">
          {isOn ? "Turn off" : "Turn on"}
        </button>
      </span>
    </div>
  );
}
