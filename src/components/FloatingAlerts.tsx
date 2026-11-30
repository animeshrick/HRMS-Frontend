// Floating cards in the top right corner of the screen ("Ann Employee: Are you free at 4?"). Unlike the small toasts at the bottom
// they can be clicked to open the thing they are about, and they stay a little longer (until closed, or 8 seconds after the mouse leaves).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "./icons";

interface FloatingAlertInput {
  /** A new alert with the same key replaces the earlier one (one card per person, not a stack of them). */
  key: string;
  title: string;
  body: string;
  /** Runs when the card is clicked. The card closes first. */
  onOpen?: () => void;
}

interface FloatingAlertItem extends FloatingAlertInput {
  id: number;
}

interface FloatingAlertsApi {
  show: (alert: FloatingAlertInput) => void;
}

// Outside a provider (a test that renders one page alone) showing an alert does nothing.
const FloatingAlertsContext = createContext<FloatingAlertsApi>({ show: () => undefined });

const SHOW_MILLISECONDS = 8000;
const MAXIMUM_SHOWN = 3;

function FloatingAlertCard({ alert, onClose }: { alert: FloatingAlertItem; onClose: () => void }) {
  const [isHovered, setIsHovered] = useState(false);

  // Goes away by itself, but not while the mouse is on it (the timer starts again once the mouse leaves).
  useEffect(() => {
    if (isHovered) {
      return undefined;
    }
    const timer = setTimeout(onClose, SHOW_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [isHovered, onClose]);

  return (
    <div
      data-testid="floating-alert"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="toast-in pointer-events-auto relative rounded-xl border border-line bg-surface shadow-pop"
    >
      <button
        type="button"
        onClick={() => {
          onClose();
          alert.onOpen?.();
        }}
        className="block w-full rounded-xl py-3 pl-4 pr-10 text-left transition hover:bg-surface-2"
      >
        <span className="block truncate text-sm font-semibold text-ink">{alert.title}</span>
        <span className="mt-0.5 line-clamp-2 break-words text-sm text-ink-2">{alert.body}</span>
      </button>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="absolute right-2 top-2 rounded-lg p-1.5 text-ink-3 transition hover:bg-surface-2 hover:text-ink">
        <CloseIcon />
      </button>
    </div>
  );
}

export function FloatingAlertsProvider({ children }: { children: ReactNode }) {
  const [alerts, setAlerts] = useState<FloatingAlertItem[]>([]);
  const nextIdReference = useRef(1);

  const show = useCallback((alert: FloatingAlertInput) => {
    const id = nextIdReference.current++;
    setAlerts((current) => [...current.filter((item) => item.key !== alert.key), { ...alert, id }].slice(-MAXIMUM_SHOWN));
  }, []);
  const close = useCallback((id: number) => setAlerts((current) => current.filter((item) => item.id !== id)), []);
  const api = useMemo<FloatingAlertsApi>(() => ({ show }), [show]);

  return (
    <FloatingAlertsContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {alerts.map((alert) => (
          <FloatingAlertCard key={alert.id} alert={alert} onClose={() => close(alert.id)} />
        ))}
      </div>
    </FloatingAlertsContext.Provider>
  );
}

export function useFloatingAlerts(): FloatingAlertsApi {
  return useContext(FloatingAlertsContext);
}
