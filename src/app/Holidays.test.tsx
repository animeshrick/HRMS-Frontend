import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import { afterEach, beforeEach } from "vitest";
import { App } from "./App";
import { AuthProvider } from "./AuthContext";
import { daysBetween } from "../lib/time";
import { mockRoutes, renderWithProviders, storeSession } from "../test/renderWithProviders";

// "Today" is 30 Nov 2026 in Indian time. Only Date is faked, so waiting for the page to load still works.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T06:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// The real app does not retry a failed request (see main.tsx), so a test of an error state renders the same way.
function renderWithoutRetries(element: ReactNode, startPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[startPath]}>
        <AuthProvider>{element}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// Out of date order on purpose: the page sorts them.
const HOLIDAYS = [
  { holiday_date: "2027-01-26", name: "Republic Day" },
  { holiday_date: "2026-12-25", name: "Christmas" },
  { holiday_date: "2026-10-02", name: "Gandhi Jayanti" },
  { holiday_date: "2027-01-01", name: "New Year" },
];

describe("holiday list page", () => {
  it("lists the holidays by year, oldest first, and points out the next one", async () => {
    storeSession();
    mockRoutes({ "GET /holidays": { body: HOLIDAYS } });
    renderWithProviders(<App />, "/holiday-list");

    expect(await screen.findByRole("heading", { name: "Holiday list" })).toBeInTheDocument();
    const next = await screen.findByRole("region", { name: "Next holiday" });
    expect(next).toHaveTextContent("Christmas");
    expect(next).toHaveTextContent("25 December 2026");
    expect(next).toHaveTextContent("in 25 days");

    const rows2026 = within(screen.getByRole("region", { name: "Holidays in 2026" })).getAllByRole("listitem");
    expect(rows2026.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Gandhi Jayanti"),
      expect.stringContaining("Christmas"),
    ]);
    expect(rows2026[0]).toHaveTextContent("Past");
    expect(rows2026[1]).toHaveTextContent("Friday");
    expect(rows2026[1]).toHaveTextContent("In 25 days");

    const rows2027 = within(screen.getByRole("region", { name: "Holidays in 2027" })).getAllByRole("listitem");
    expect(rows2027.map((row) => row.textContent)).toEqual([
      expect.stringContaining("New Year"),
      expect.stringContaining("Republic Day"),
    ]);
  });

  it("says so when there are no holidays", async () => {
    storeSession();
    mockRoutes({ "GET /holidays": { body: [] } });
    renderWithProviders(<App />, "/holiday-list");
    expect(await screen.findByText("No holidays have been added yet.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Next holiday" })).not.toBeInTheDocument();
  });

  it("shows the error when the holidays cannot be loaded", async () => {
    storeSession();
    mockRoutes({ "GET /holidays": { status: 500, body: { detail: "down" } } });
    renderWithoutRetries(<App />, "/holiday-list");
    expect(await screen.findByRole("alert")).toHaveTextContent("The server had a problem. Please try again in a moment.");
  });

  it("has a sidebar link for everyone, the super admin included", async () => {
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    mockRoutes({ "GET /holidays": { body: HOLIDAYS } });
    renderWithProviders(<App />, "/holiday-list");
    expect(await screen.findByRole("link", { name: "Holiday list" })).toHaveAttribute("href", "/holiday-list");
    expect(await screen.findByRole("region", { name: "Holidays in 2026" })).toBeInTheDocument();
  });

  it("counts whole days between two dates", () => {
    expect(daysBetween("2026-11-30", "2026-12-25")).toBe(25);
    expect(daysBetween("2026-11-30", "2026-11-30")).toBe(0);
    expect(daysBetween("2026-11-30", "2026-11-27")).toBe(-3);
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3); // across a year end
  });
});

describe("holidays on the attendance calendar", () => {
  const SUMMARY = { present: 1, half_day: 0, absent: 1, incomplete: 0, on_leave: 0, holiday: 0, weekend: 1, checked_in: 0, not_checked_in: 0, late_days: 0, early_leave_days: 0, worked_minutes: 540 };
  const TODAY = {
    work_date: "2026-12-28", day_note: null, checked_in_at: null, checked_out_at: null, status: "not_checked_in", is_late: false, is_early_leave: false,
    worked_minutes: null, can_check_in: true, can_check_out: false, office_start: "10:00", office_end: "19:00", late_after: "10:45", network_check_enabled: false,
  };
  const day = (date: string, weekday: string, status: string, extra = {}) => ({
    date, weekday, status, check_in_at: null, check_out_at: null, worked_minutes: null, is_late: false, is_early_leave: false, note: null, ...extra,
  });
  const MONTH = {
    emp_id: "EMP003", full_name: "Test User", month: "2026-12", summary: SUMMARY,
    days: [
      day("2026-12-24", "Thu", "present", { check_in_at: "2026-12-24T04:30:00Z", check_out_at: "2026-12-24T13:30:00Z", worked_minutes: 540 }),
      day("2026-12-25", "Fri", "absent"), // the backend did not know it is a holiday
      day("2026-12-26", "Sat", "weekend"),
    ],
  };
  const CALENDAR_HOLIDAYS = [
    { holiday_date: "2026-12-24", name: "Winter Break" },
    { holiday_date: "2026-12-25", name: "Christmas" },
    { holiday_date: "2027-01-01", name: "New Year" },
  ];

  it("marks a holiday with its name, keeps a worked day's own colour, and leaves weekends alone", async () => {
    storeSession();
    mockRoutes({
      "GET /attendance/today": { body: TODAY },
      "GET /attendance/mine?month=2026-12": { body: MONTH },
      "GET /holidays": { body: CALENDAR_HOLIDAYS },
    });
    renderWithProviders(<App />, "/attendance");

    const christmas = await screen.findByRole("button", { name: "2026-12-25 Company holiday (Christmas)" });
    expect(screen.getByRole("button", { name: "2026-12-24 Present (Company holiday: Winter Break)" })).toBeInTheDocument(); // came in, so still Present
    expect(screen.getByRole("button", { name: "2026-12-26 Weekend" })).toBeInTheDocument();
    expect(christmas).toHaveTextContent("H");

    await userEvent.click(christmas);
    expect(screen.getByTestId("day-details")).toHaveTextContent("2026-12-25 Fri: Company holiday");
    expect(screen.getByTestId("day-details")).toHaveTextContent("Company holiday: Christmas");

    // The line under the calendar lists this month's holidays only.
    const list = screen.getByTestId("month-holidays");
    expect(list).toHaveTextContent("Winter Break");
    expect(list).toHaveTextContent("Christmas");
    expect(list).not.toHaveTextContent("New Year");
  });

  it("flags past company holidays, one that falls on a Sunday included, and leaves other weekends alone", async () => {
    // The company calendar of 30 Nov 2026: two holidays already behind us (both Sundays) and three still to come.
    const FIVE = [
      { holiday_date: "2026-11-01", name: "Test 01" },
      { holiday_date: "2026-11-29", name: "Test Holiday" },
      { holiday_date: "2026-12-25", name: "Christmas" },
      { holiday_date: "2027-01-01", name: "New Year" },
      { holiday_date: "2027-01-26", name: "Republic Day" },
    ];
    const NOVEMBER = {
      emp_id: "EMP003", full_name: "Test User", month: "2026-11", summary: SUMMARY,
      days: [
        day("2026-11-01", "Sun", "weekend", { note: "Test 01" }),
        day("2026-11-02", "Mon", "absent"),
        day("2026-11-08", "Sun", "weekend"),
        day("2026-11-29", "Sun", "weekend", { note: "Test Holiday" }),
        day("2026-11-30", "Mon", "not_checked_in"),
      ],
    };
    storeSession();
    mockRoutes({
      "GET /attendance/today": { body: { ...TODAY, work_date: "2026-11-30" } },
      "GET /attendance/mine?month=2026-11": { body: NOVEMBER },
      "GET /holidays": { body: FIVE },
    });
    renderWithProviders(<App />, "/attendance");

    const first = await screen.findByRole("button", { name: "2026-11-01 Company holiday (Test 01)" });
    const second = screen.getByRole("button", { name: "2026-11-29 Company holiday (Test Holiday)" });
    for (const cell of [first, second]) {
      expect(cell).toHaveTextContent("H");
      expect(cell).toHaveClass("bg-holiday-soft");                 // blue, not the grey of a plain weekend
      expect(cell).toHaveAttribute("title", expect.stringContaining("Company holiday: "));
    }
    expect(screen.getByRole("button", { name: "2026-11-08 Weekend" })).toHaveClass("bg-surface-2");   // an ordinary Sunday is untouched
    expect(screen.getByRole("button", { name: "2026-11-02 Absent" })).toBeInTheDocument();

    await userEvent.click(second);
    expect(screen.getByTestId("day-details")).toHaveTextContent("2026-11-29 Sun: Company holiday");
    expect(screen.getByTestId("day-details")).toHaveTextContent("Test Holiday");

    const list = screen.getByTestId("month-holidays");
    expect(list).toHaveTextContent("Test 01");
    expect(list).toHaveTextContent("Test Holiday");
    expect(list).not.toHaveTextContent("Christmas");               // that one belongs to December
  });

  it("still shows the calendar when the holidays cannot be loaded", async () => {
    storeSession();
    mockRoutes({
      "GET /attendance/today": { body: TODAY },
      "GET /attendance/mine?month=2026-12": { body: MONTH },
      "GET /holidays": { status: 500, body: { detail: "down" } },
    });
    renderWithoutRetries(<App />, "/attendance");
    expect(await screen.findByRole("button", { name: "2026-12-25 Absent" })).toBeInTheDocument();
    expect(screen.queryByTestId("month-holidays")).not.toBeInTheDocument();
  });
});
