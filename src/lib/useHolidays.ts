// The company holidays, loaded once and shared by the Holiday list page and the attendance calendars.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getHolidays } from "../api/holidays";
import type { Holiday } from "../api/types";
import { useAuth } from "../app/AuthContext";

const HOLIDAYS_STALE_MILLISECONDS = 10 * 60_000; // they change a few times a year, so a fresh copy every ten minutes is plenty

export function useHolidays() {
  const { session } = useAuth();
  const query = useQuery({
    queryKey: ["holidays"],
    queryFn: () => getHolidays(session!.accessToken),
    enabled: session !== null,
    staleTime: HOLIDAYS_STALE_MILLISECONDS,
  });
  // Always a list, oldest date first, even while loading or if the answer is not a list.
  const holidays: Holiday[] = useMemo(
    () => (Array.isArray(query.data) ? [...query.data].sort((first, second) => first.holiday_date.localeCompare(second.holiday_date)) : []),
    [query.data],
  );
  return { holidays, query };
}
