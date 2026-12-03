// A month of attendance: the summary line and one cell per day, every day of the month (days after today are "upcoming"
// unless they are a weekend, a company holiday, or approved leave or WFH). Used by the Attendance page, the team page and the Reports page.
import { useMemo, useState } from "react";
import type { AttendanceDay, AttendanceMonth } from "../api/types";
import { formatClock, formatDayLabel, formatMinutes } from "../lib/time";
import { useHolidays } from "../lib/useHolidays";

const STATUS_TEXT: Record<string, string> = {
  present: "Present",
  half_day: "Half day",
  absent: "Absent",
  incomplete: "No check-out",
  on_leave: "On leave",
  wfh: "WFH",
  holiday: "Company holiday",
  weekend: "Weekend",
  checked_in: "Checked in",
  not_checked_in: "Not checked in yet",
  upcoming: "Upcoming",
};

// Background of a day in the calendar.
const CELL_COLOUR: Record<string, string> = {
  present: "bg-ok-soft text-ok",
  half_day: "bg-warn-soft text-warn",
  absent: "bg-bad-soft text-bad",
  incomplete: "bg-bad-soft text-bad",
  on_leave: "bg-leave-soft text-leave",
  wfh: "bg-wfh-soft text-wfh",
  holiday: "bg-holiday-soft text-holiday",
  weekend: "bg-surface-2 text-ink-3",
  checked_in: "bg-ok-soft text-ok",
  not_checked_in: "bg-surface text-ink-2 border border-line",
  upcoming: "bg-surface text-ink-3 border border-dashed border-line",       // a working day that has not come yet: never shown as absent
};

const WEEK_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATUS_COLOUR: Record<string, string> = {
  present: "text-ok",
  half_day: "text-warn",
  absent: "text-bad",
  incomplete: "text-bad",
  on_leave: "text-leave",
  wfh: "text-wfh",
  checked_in: "text-ok",
  holiday: "text-holiday",
  upcoming: "text-ink-3",
};

// A day where something real happened keeps its own colour even on a company holiday (someone came in, or was on leave).
// Any other day on a holiday is shown as the company holiday, a Saturday or Sunday included, because nobody is expected to check in on it.
const KEEPS_OWN_STATUS = new Set(["present", "half_day", "incomplete", "checked_in", "on_leave", "wfh"]);

function shownStatus(status: string, holidayName: string | undefined): string {
  return holidayName && !KEEPS_OWN_STATUS.has(status) ? "holiday" : status;
}

export function statusText(status: string): string {
  return STATUS_TEXT[status] ?? status;
}

export function DayMarks({ day }: { day: Pick<AttendanceDay, "is_late" | "is_early_leave"> }) {
  return (
    <>
      {day.is_late && <span className="ml-1 rounded bg-warn-soft px-1.5 text-xs text-warn">Late</span>}
      {day.is_early_leave && <span className="ml-1 rounded bg-warn-soft px-1.5 text-xs text-warn">Early leave</span>}
    </>
  );
}

function DayDetails({ day, holidayName }: { day: AttendanceDay; holidayName?: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-3 text-sm" data-testid="day-details">
      <p className="font-medium">
        {day.date} {day.weekday}: <span className={STATUS_COLOUR[day.status] ?? "text-ink-2"}>{statusText(day.status)}</span>
        <DayMarks day={day} />
      </p>
      {day.status === "upcoming" && <p className="text-ink-2">This day has not come yet.</p>}
      {holidayName && !day.note?.includes(holidayName) && <p className="text-holiday">Company holiday: {holidayName}</p>}
      {day.note && <p className="text-ink-2">{day.note}</p>}
      {(day.check_in_at || day.check_out_at) && (
        <p className="text-ink-2">
          In {formatClock(day.check_in_at) || "-"} | Out {formatClock(day.check_out_at) || "-"}
          {day.worked_minutes !== null && ` | Worked ${formatMinutes(day.worked_minutes)}`}
        </p>
      )}
      {day.check_in_reason && <p className="break-words text-ink-2">Reason for the late check-in: {day.check_in_reason}</p>}
      {day.check_out_reason && <p className="break-words text-ink-2">Reason for the early check-out: {day.check_out_reason}</p>}
    </div>
  );
}

/** A month as a calendar. Hover or click a day to see its check-in and check-out below. */
export function MonthTable({ month }: { month: AttendanceMonth }) {
  const { summary } = month;
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const shownDate = hoveredDate ?? selectedDate;
  const shownDay = month.days.find((day) => day.date === shownDate) ?? null;
  const { holidays } = useHolidays();
  const holidayNames = useMemo(() => new Map(holidays.map((holiday) => [holiday.holiday_date, holiday.name] as const)), [holidays]);
  const holidaysThisMonth = holidays.filter((holiday) => holiday.holiday_date.startsWith(month.month));
  // Empty cells before the 1st so that the weekdays line up (the week starts on Monday).
  const firstDate = month.days[0]?.date;
  const emptyCellsBefore = firstDate ? (new Date(`${firstDate}T00:00:00Z`).getUTCDay() + 6) % 7 : 0;

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">
        Present {summary.present}, half day {summary.half_day}, absent {summary.absent}, on leave {summary.on_leave}, working from home{" "}
        {summary.wfh}, late {summary.late_days}, early leave {summary.early_leave_days}. Worked {formatMinutes(summary.worked_minutes)}.
        {summary.incomplete > 0 && ` No check-out on ${summary.incomplete} day(s).`}
      </p>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-3">
        {WEEK_HEADERS.map((name) => (
          <div key={name}>{name}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Calendar">
        {Array.from({ length: emptyCellsBefore }, (_, index) => (
          <div key={`empty-${index}`} />
        ))}
        {month.days.map((day) => {
          const holidayName = holidayNames.get(day.date);
          const status = shownStatus(day.status, holidayName);
          return (
            <button
              key={day.date}
              type="button"
              aria-label={`${day.date} ${statusText(status)}${holidayName ? (status === "holiday" ? ` (${holidayName})` : ` (Company holiday: ${holidayName})`) : ""}`}
              title={holidayName ? `Company holiday: ${holidayName}` : undefined}
              aria-pressed={selectedDate === day.date}
              onClick={() => setSelectedDate(selectedDate === day.date ? null : day.date)}
              onMouseEnter={() => setHoveredDate(day.date)}
              onMouseLeave={() => setHoveredDate(null)}
              onFocus={() => setHoveredDate(day.date)}
              onBlur={() => setHoveredDate(null)}
              className={`flex h-12 flex-col items-center justify-center rounded-lg text-sm transition hover:brightness-95 ${CELL_COLOUR[status] ?? "bg-surface"} ${
                selectedDate === day.date ? "ring-2 ring-brand" : ""
              }`}
            >
              <span>{Number(day.date.slice(8))}</span>
              {(day.is_late || day.is_early_leave || holidayName) && (
                <span className="text-[10px] leading-none">
                  {day.is_late && "L"}
                  {day.is_early_leave && "E"}
                  {holidayName && "H"}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-ink-3">
        Green present, yellow half day, red absent or no check-out, purple leave, teal WFH, blue company holiday, dashed outline upcoming day. L is late, E is early leave, H is a company holiday.
      </p>
      {holidaysThisMonth.length > 0 && (
        <p className="text-sm text-ink-2" data-testid="month-holidays">
          Company holidays this month: {holidaysThisMonth.map((holiday) => `${holiday.name} (${formatDayLabel(holiday.holiday_date)})`).join(", ")}.
        </p>
      )}
      {shownDay ? (
        <DayDetails day={{ ...shownDay, status: shownStatus(shownDay.status, holidayNames.get(shownDay.date)) }} holidayName={holidayNames.get(shownDay.date)} />
      ) : (
        <p className="text-sm text-ink-3">Hover or click a day to see the details.</p>
      )}
    </div>
  );
}
