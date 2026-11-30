// Native browser notifications (the pop-ups that appear on the desktop, even when this tab is in the background).
//
// The browser decides whether they are allowed (the permission), and the person can also turn them off
// inside the app (the preference below). A notification is shown only when both say yes. These alerts
// work while the app is open in a browser tab. They are not push messages: nothing arrives once the tab is closed.

/** "unsupported" is a browser without the Notification feature. The rest are the browser's own permission values. */
export type NotificationSupport = "unsupported" | NotificationPermission;

const PREFERENCE_KEY = "browser-notifications";
const PROMPT_DISMISSED_KEY = "browser-notifications-prompt-dismissed";

export function isSupported(): boolean {
  return typeof Notification !== "undefined";
}

export function getPermission(): NotificationSupport {
  return isSupported() ? Notification.permission : "unsupported";
}

/** The person's own switch inside the app. On unless they turned it off. */
export function isEnabledByUser(): boolean {
  try {
    return window.localStorage.getItem(PREFERENCE_KEY) !== "off";
  } catch {
    return true; // storage blocked: behave as on
  }
}

export function setEnabledByUser(isOn: boolean): void {
  try {
    window.localStorage.setItem(PREFERENCE_KEY, isOn ? "on" : "off");
  } catch {
    // The switch is a convenience; the app works without it.
  }
}

export function wasPromptDismissed(): boolean {
  try {
    return window.localStorage.getItem(PROMPT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissPrompt(): void {
  try {
    window.localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore: the card may come back on the next visit.
  }
}

/** Asks the browser for permission. Must be called from a click, or the browser may ignore it. */
export function requestPermission(): Promise<NotificationSupport> {
  if (!isSupported()) {
    return Promise.resolve("unsupported");
  }
  return new Promise((resolve) => {
    try {
      // Older Safari answers through the callback, newer browsers through the promise: either one settles this.
      const answer = Notification.requestPermission((result) => resolve(result));
      if (answer && typeof answer.then === "function") {
        answer.then(resolve, () => resolve(getPermission()));
      }
    } catch {
      resolve(getPermission());
    }
  });
}

export function canShowNotifications(): boolean {
  return getPermission() === "granted" && isEnabledByUser();
}

interface BrowserNotificationOptions {
  title: string;
  body?: string;
  /** A notification with the same tag replaces the earlier one instead of stacking up. */
  tag?: string;
  /** Runs when the person clicks the notification. The window is brought to the front first. */
  onClick?: () => void;
}

/** Shows a notification. Does nothing (and returns false) when it is not allowed or the browser refuses. */
export function showBrowserNotification({ title, body, tag, onClick }: BrowserNotificationOptions): boolean {
  if (!canShowNotifications()) {
    return false;
  }
  try {
    const notification = new Notification(title, { body, tag, icon: "/logo.png" });
    notification.onclick = () => {
      window.focus();
      onClick?.();
      notification.close();
    };
    return true;
  } catch {
    return false; // some mobile browsers do not allow this constructor
  }
}
