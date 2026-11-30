import { useMemo } from "react";
import type { Holiday } from "../api/types";
import { ErrorMessage } from "../components/ErrorMessage";
import { SkeletonRows } from "../components/Loading";
import { Badge, Card, CardTitle, PageHeader } from "../components/ui";
import { describeError } from "../lib/errors";
import { companyToday, daysBetween } from "../lib/time";
import { useHolidays } from "../lib/useHolidays";

const weekdayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long" });
const monthShortFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "short" });
const longDateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Formats a "YYYY-MM-DD" text. Text that is not a date comes back as it is, instead of throwing. */
function formatDate(format: Intl.DateTimeFormat, dateText: string): string {
  const moment = new Date(`${dateText}T00:00:00Z`);
  return Number.isNaN(moment.getTime()) ? dateText : format.format(moment);
}

/** 0 -> "Today", 1 -> "Tomorrow", 25 -> "In 25 days", -3 -> "Past". */
function whenText(days: number): string {
  if (days === 0) {
    return "Today";
  }
  if (days === 1) {
    return "Tomorrow";
  }
  return days > 1 ? `In ${days} days` : "Past";
}

/** The holidays (already in date order) split by year, so each year gets its own card. */
function groupByYear(holidays: Holiday[]): [string, Holiday[]][] {
  const years = new Map<string, Holiday[]>();
  for (const holiday of holidays) {
    const year = holiday.holiday_date.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), holiday]);
  }
  return [...years.entries()];
}

export function HolidayListPage() {
  const { holidays, query } = useHolidays();
  const today = companyToday();
  const nextHoliday = holidays.find((holiday) => holiday.holiday_date >= today);
  const years = useMemo(() => groupByYear(holidays), [holidays]);

  return (
    <div className="page page-narrow">
      <PageHeader title="Holiday list" subtitle="Company holidays. They are marked on the attendance calendar too." />

      {query.isError && <ErrorMessage message={describeError(query.error)} />}
      {query.isPending && (
        <Card>
          <SkeletonRows rows={4} />
        </Card>
      )}
      {query.data && holidays.length === 0 && <p className="card text-sm text-ink-3">No holidays have been added yet.</p>}

      {nextHoliday && (
        <Card label="Next holiday">
          <p className="text-sm text-ink-3">Next holiday</p>
          <p className="mt-1 text-xl font-semibold text-ink">{nextHoliday.name}</p>
          <p className="mt-1 text-sm text-ink-2">
            {formatDate(longDateFormat, nextHoliday.holiday_date)} ({whenText(daysBetween(today, nextHoliday.holiday_date)).toLowerCase()})
          </p>
        </Card>
      )}

      {years.map(([year, yearHolidays]) => (
        <Card key={year} label={`Holidays in ${year}`}>
          <CardTitle aside={<span className="text-xs text-ink-3">{yearHolidays.length === 1 ? "1 holiday" : `${yearHolidays.length} holidays`}</span>}>{year}</CardTitle>
          <ul className="divide-y divide-line">
            {yearHolidays.map((holiday) => {
              const days = daysBetween(today, holiday.holiday_date);
              const tone = days < 0 ? "neutral" : days === 0 ? "brand" : "holiday";
              return (
                <li key={`${holiday.holiday_date}-${holiday.name}`} className={`flex items-center gap-3 py-3 ${days < 0 ? "opacity-60" : ""}`}>
                  <time
                    dateTime={holiday.holiday_date}
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-holiday-soft text-holiday"
                  >
                    <span className="text-lg font-semibold leading-none">{Number(holiday.holiday_date.slice(8))}</span>
                    <span className="mt-0.5 text-[10px] uppercase leading-none">{formatDate(monthShortFormat, holiday.holiday_date)}</span>
                  </time>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{holiday.name}</span>
                    <span className="block text-sm text-ink-3">{formatDate(weekdayFormat, holiday.holiday_date)}</span>
                  </span>
                  <span className="shrink-0">
                    <Badge tone={tone}>{whenText(days)}</Badge>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}
