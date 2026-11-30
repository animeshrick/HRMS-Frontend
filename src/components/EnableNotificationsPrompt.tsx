// A card on the Home page that asks once to turn on browser notifications. It disappears after "Not now",
// after the browser has been asked, and when the browser does not support notifications at all.
import { useState } from "react";
import { dismissPrompt, wasPromptDismissed } from "../lib/browserNotifications";
import { useBrowserNotificationSettings } from "../lib/useBrowserNotificationSettings";
import { BUTTON_PRIMARY, BUTTON_QUIET, Card, CardTitle } from "./ui";

export function EnableNotificationsPrompt() {
  const { permission, enable } = useBrowserNotificationSettings();
  const [isDismissed, setIsDismissed] = useState(wasPromptDismissed);
  const [wasBlocked, setWasBlocked] = useState(false);

  if (permission === "unsupported" || isDismissed) {
    return null;
  }
  // Only the question is worth a card. Already allowed, or blocked earlier: the bell panel has the details.
  if (permission !== "default" && !wasBlocked) {
    return null;
  }

  function notNow() {
    dismissPrompt();
    setIsDismissed(true);
  }

  async function enableNotifications() {
    await enable();
    if (getBlockedNow()) {
      setWasBlocked(true);
    }
  }

  return (
    <Card label="Browser notifications">
      <CardTitle>Get alerts in your browser</CardTitle>
      {wasBlocked ? (
        <>
          <p className="text-sm text-ink-2">
            Your browser blocked notifications for this site. To get alerts, allow them in your browser's site settings (the lock icon next to the address), then reload the page.
          </p>
          <button type="button" onClick={notNow} className={`${BUTTON_QUIET} mt-3`}>
            Close
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-2">
            Leave decisions, document requests and new messages pop up on your screen, even when this tab is in the background. They work while the app is open in your browser.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void enableNotifications()} className={BUTTON_PRIMARY}>
              Enable notifications
            </button>
            <button type="button" onClick={notNow} className={BUTTON_QUIET}>
              Not now
            </button>
          </div>
        </>
      )}
    </Card>
  );
}

function getBlockedNow(): boolean {
  return typeof Notification !== "undefined" && Notification.permission === "denied";
}
