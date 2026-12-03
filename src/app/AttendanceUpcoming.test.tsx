import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach } from "vitest";
import { App } from "./App";
import type { AttendanceDay, AttendanceMonth } from "../api/types";
import { MonthTable } from "../components/MonthTable";
import { mockRoutes, renderWithProviders, storeSession } from "../test/renderWithProviders";

// "Today" is Wednesday 2 Dec 2026. Only Date is faked, so waiting for the page to load still works.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T06:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const SUMMARY = { present: 1, half_day: 0, absent: 0, incomplete: 0, on_leave: 0, wfh: 0, holiday: 0, weekend: 0, checked_in: 0, not_checked_in: 1, late_days: 0, early_leave_days: 0, worked_minutes: 540 };
const TODAY = {
  work_date: "2026-12-02", day_note: null, checked_in_at: null, checked_out_at: null, status: "not_checked_in", is_late: false, is_early_leave: false,
  worked_minutes: null, can_check_in: true, can_check_out: false, office_start: "10:00", office_end: "19:00", late_after: "10:45", network_check_enabled: false,
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** All 31 days of December 2026 the way the backend now sends them. 1 Dec is a Tuesday. */
function december(): AttendanceMonth {
  const days: AttendanceDay[] = [];
  for (let number = 1; number <= 31; number++) {
    const date = `2026-12-${String(number).padStart(2, "0")}`;
    days.push({ date, weekday: "", status: "upcoming", check_in_at: null, check_out_at: null, worked_minutes: null, is_late: false, is_early_leave: false, check_in_reason: null, check_out_reason: null, note: null });
  }
  // 1 Dec 2026 is a Tuesday.
  days.forEach((day, index) => {
    day.weekday = WEEKDAYS[(index + 1) % 7]!;
    if (day.weekday === "Sat" || day.weekday === "Sun") day.status = "weekend";
  });
  const set = (date: string, change: Partial<AttendanceDay>) => Object.assign(days.find((day) => day.date === date)!, change);
  set("2026-12-01", { status: "present", check_in_at: "2026-12-01T04:30:00Z", check_out_at: "2026-12-01T13:30:00Z", worked_minutes: 540 });
  set("2026-12-02", { status: "not_checked_in" });
  set("2026-12-09", { status: "on_leave", note: "Casual Leave (full day)" });
  set("2026-12-10", { status: "wfh", note: "Work From Home (full day)" });
  set("2026-12-25", { status: "holiday", note: "Christmas" });
  return { emp_id: "EMP003", full_name: "Test User", month: "2026-12", summary: SUMMARY, days };
}

const ROUTES = {
  "GET /attendance/today": { body: TODAY },
  "GET /attendance/mine?month=2026-12": { body: december() },
  "GET /holidays": { body: [{ holiday_date: "2026-12-25", name: "Christmas" }] },
};

describe("the attendance calendar shows every day of the month", () => {
  it("shows all 31 days, lining the 1st up under Tuesday", async () => {
    storeSession();
    mockRoutes(ROUTES);
    renderWithProviders(<App />, "/attendance");

    const grid = await screen.findByRole("grid", { name: "Calendar" });
    const cells = within(grid).getAllByRole("button");
    expect(cells).toHaveLength(31);
    expect(cells[0]).toHaveAccessibleName(/^2026-12-01 Present/);
    expect(cells[30]).toHaveAccessibleName("2026-12-31 Upcoming");
    expect(grid.children).toHaveLength(32);                      // one blank cell before Tuesday 1 Dec, then the 31 days
  });

  it("marks days to come as upcoming, never absent, in a quiet dashed style", async () => {
    storeSession();
    mockRoutes(ROUTES);
    renderWithProviders(<App />, "/attendance");

    const upcoming = await screen.findByRole("button", { name: "2026-12-03 Upcoming" });
    expect(upcoming).toHaveClass("border-dashed");
    expect(upcoming).not.toHaveClass("bg-bad-soft");
    expect(screen.queryByRole("button", { name: /Absent/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2026-12-02 Not checked in yet" })).toBeInTheDocument();   // today is not upcoming
  });

  it("keeps a future weekend, leave, WFH and company holiday as what they are", async () => {
    storeSession();
    mockRoutes(ROUTES);
    renderWithProviders(<App />, "/attendance");

    expect(await screen.findByRole("button", { name: "2026-12-05 Weekend" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2026-12-09 On leave" })).toHaveClass("bg-leave-soft");
    expect(screen.getByRole("button", { name: "2026-12-10 WFH" })).toHaveClass("bg-wfh-soft");
    const christmas = await screen.findByRole("button", { name: "2026-12-25 Company holiday (Christmas)" });   // the name arrives with the holiday list
    expect(christmas).toHaveClass("bg-holiday-soft");
    expect(christmas).toHaveTextContent("H");
  });

  it("explains an upcoming day when it is clicked, and the legend names it", async () => {
    storeSession();
    mockRoutes(ROUTES);
    renderWithProviders(<App />, "/attendance");

    await userEvent.click(await screen.findByRole("button", { name: "2026-12-14 Upcoming" }));
    const details = screen.getByTestId("day-details");
    expect(details).toHaveTextContent("2026-12-14 Mon: Upcoming");
    expect(details).toHaveTextContent("This day has not come yet.");
    expect(screen.getByText(/dashed outline upcoming day/)).toBeInTheDocument();
  });

  it("keeps the summary line as the backend counted it (days up to today only)", async () => {
    storeSession();
    mockRoutes(ROUTES);
    renderWithProviders(<App />, "/attendance");
    await screen.findByRole("grid", { name: "Calendar" });
    expect(screen.getByText(/Present 1, half day 0, absent 0, on leave 0/)).toBeInTheDocument();
  });

  it("does not offer a month after the current one", async () => {
    storeSession();
    mockRoutes(ROUTES);
    renderWithProviders(<App />, "/attendance");
    await screen.findByRole("grid", { name: "Calendar" });
    const picker = document.querySelector('input[type="month"]') as HTMLInputElement;
    expect(picker.max).toBe("2026-12");
  });
});

describe("the same calendar on the team and report person views", () => {
  it("renders upcoming days wherever MonthTable is used", async () => {
    mockRoutes({ "GET /holidays": { body: [] } });
    renderWithProviders(<MonthTable month={december()} />);
    expect(await screen.findByRole("button", { name: "2026-12-31 Upcoming" })).toBeInTheDocument();
  });
});
