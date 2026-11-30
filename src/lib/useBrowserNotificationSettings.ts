// What the notification controls show and do: the browser's permission, the person's own switch, and the buttons.
import { useEffect, useState } from "react";
import {
  getPermission,
  isEnabledByUser,
  requestPermission,
  setEnabledByUser,
  showBrowserNotification,
  type NotificationSupport,
} from "./browserNotifications";

export function useBrowserNotificationSettings() {
  const [permission, setPermission] = useState<NotificationSupport>(getPermission);
  const [isOn, setIsOn] = useState(isEnabledByUser);

  // The person may change the permission in the browser's own settings, so look again when they come back to this tab.
  useEffect(() => {
    const refresh = () => {
      setPermission(getPermission());
      setIsOn(isEnabledByUser());
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  async function enable() {
    const result = await requestPermission();
    setPermission(result);
    if (result === "granted") {
      setEnabledByUser(true);
      setIsOn(true);
      showBrowserNotification({
        title: "Notifications are on",
        body: "You will see leave decisions, document requests and new messages here.",
        tag: "notifications-enabled",
      });
    }
  }

  function setOn(next: boolean) {
    setEnabledByUser(next);
    setIsOn(next);
  }

  function sendTest() {
    showBrowserNotification({ title: "Test notification", body: "Browser notifications are working.", tag: "notifications-test" });
  }

  return { permission, isOn, enable, turnOn: () => setOn(true), turnOff: () => setOn(false), sendTest };
}
