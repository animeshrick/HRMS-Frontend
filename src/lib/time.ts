// Times are saved in UTC. They are always shown in Indian time, whatever the computer's own time zone is.
const INDIAN_TIME_ZONE = "Asia/Kolkata";

// "en-CA" formats as YYYY-MM-DD, which is what the API uses for dates and what
// compares correctly as plain text.
const isoDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: INDIAN_TIME_ZONE });

const dateOnlyFormat = new Intl.DateTimeFormat("en-IN", { timeZone: INDIAN_TIME_ZONE, day: "2-digit", month: "short", year: "numeric" });
const timeOnlyFormat = new Intl.DateTimeFormat("en-IN", { timeZone: INDIAN_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const fullFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: INDIAN_TIME_ZONE,
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

/** "Today, 10:41 PM" or "08 Nov 2026, 10:41 PM". The text is empty if the time cannot be read. */
export function formatShortTime(isoText: string, now: Date = new Date()): string {
  const moment = new Date(isoText);
  if (Number.isNaN(moment.getTime())) {
    return "";
  }
  const dayText = dateOnlyFormat.format(moment) === dateOnlyFormat.format(now) ? "Today" : dateOnlyFormat.format(moment);
  return `${dayText}, ${timeOnlyFormat.format(moment).toUpperCase()}`;
}

/** "Monday, 09 November 2026 at 10:41:35 PM IST" (shown when the mouse is over the short time). */
export function formatFullTime(isoText: string): string {
  const moment = new Date(isoText);
  if (Number.isNaN(moment.getTime())) {
    return "";
  }
  return `${fullFormat.format(moment).toUpperCase().replace(" AT ", " at ")} IST`;
}


/** "10:05 AM" or "7:30 PM" (12 hour clock) in Indian time. Empty text when there is no time. */
export function formatClock(isoText: string | null | undefined): string {
  if (!isoText) {
    return "";
  }
  const moment = new Date(isoText);
  return Number.isNaN(moment.getTime()) ? "" : timeOnlyFormat.format(moment).toUpperCase();
}

/** 275 -> "4h 35m". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return "";
  }
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** Today's date in Indian time, as "YYYY-MM-DD". The backend decides the same way (leave/service.py get_today). */
export function companyToday(now: Date = new Date()): string {
  return isoDateFormat.format(now);
}

/** "2026-11-12" -> "2026-11-01". */
export function firstOfMonth(dayText: string): string {
  return `${dayText.slice(0, 7)}-01`;
}

/** The whole month before the one a day is in: "2026-11-12" -> { start: "2026-10-01", end: "2026-10-31" }. */
export function previousMonth(dayText: string): { start: string; end: string } {
  const lastDayOfPreviousMonth = new Date(`${firstOfMonth(dayText)}T00:00:00Z`);
  lastDayOfPreviousMonth.setUTCDate(0); // day 0 is the last day of the month before
  const end = lastDayOfPreviousMonth.toISOString().slice(0, 10);
  return { start: firstOfMonth(end), end };
}

/** "2026-11-12" minus some working days (Monday to Friday), as "2026-11-03". Works on the date text only. */
export function minusWorkingDays(dayText: string, workingDays: number): string {
  const moment = new Date(`${dayText}T00:00:00Z`);
  let remaining = workingDays;
  while (remaining > 0) {
    moment.setUTCDate(moment.getUTCDate() - 1);
    const weekday = moment.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      remaining -= 1;
    }
  }
  return moment.toISOString().slice(0, 10);
}

const dayLabelFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "short" });

/** "2026-11-09" -> "Mon, 09 Nov". Text that is not a date is returned as it is. */
export function formatDayLabel(dateText: string): string {
  const moment = new Date(`${dateText}T00:00:00Z`);
  return Number.isNaN(moment.getTime()) ? dateText : dayLabelFormat.format(moment);
}

/** Whole days from one "YYYY-MM-DD" date to another: 0 for the same day, negative when the second date is earlier. */
export function daysBetween(fromDate: string, toDate: string): number {
  return Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000);
}
