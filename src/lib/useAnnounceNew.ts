import { useEffect, useRef } from "react";

/**
 * Calls announce() once for each item that appears AFTER the first successful load.
 * What is already there on the first load is only remembered, so opening the app never fires a burst of alerts for old news.
 */
export function useAnnounceNew<T>(items: T[], isLoaded: boolean, keyOf: (item: T) => string, announce: (item: T) => void): void {
  const knownKeys = useRef<Set<string> | null>(null);
  const latest = useRef({ keyOf, announce });
  useEffect(() => {
    latest.current = { keyOf, announce };
  });

  useEffect(() => {
    if (!isLoaded) {
      return;
    }
    const { keyOf: getKey, announce: tell } = latest.current;
    if (knownKeys.current === null) {
      knownKeys.current = new Set(items.map(getKey));
      return;
    }
    for (const item of items) {
      const key = getKey(item);
      if (!knownKeys.current.has(key)) {
        knownKeys.current.add(key);
        tell(item);
      }
    }
  }, [items, isLoaded]);
}
