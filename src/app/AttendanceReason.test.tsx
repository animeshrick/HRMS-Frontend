import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach } from "vitest";
import { App } from "./App";
import { callsTo, mockRoutes, renderWithProviders, storeSession } from "../test/renderWithProviders";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The clock of the test, as Indian time on 12 Nov 2026 (India is 5 hours 30 minutes ahead of UTC). Only Date is faked. */
function setIndianTime(clock: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`2026-11-12T${clock}:00+05:30`));
}

const SUMMARY = { present: 0, half_day: 0, absent: 0, incomplete: 0, on_leave: 0, holiday: 0, weekend: 0, checked_in: 1, not_checked_in: 0, late_days: 1, early_leave_days: 0, worked_minutes: 0 };
const NOT_IN = {
  work_date: "2026-11-12", day_note: null, checked_in_at: null, checked_out_at: null, status: "not_checked_in", is_late: false, is_early_leave: false,
  check_in_reason: null, check_out_reason: null, worked_minutes: null, can_check_in: true, can_check_out: false,
  office_start: "10:00", office_end: "19:00", late_after: "10:45", network_check_enabled: false,
};
const CHECKED_IN = { ...NOT_IN, status: "checked_in", checked_in_at: "2026-11-12T04:35:00Z", can_check_in: false, can_check_out: true };
const EMPTY_MONTH = { emp_id: "EMP003", full_name: "Test User", month: "2026-11", summary: SUMMARY, days: [] };

function routes(today: unknown, extra: Record<string, never> | Record<string, unknown> = {}) {
  return mockRoutes({
    "GET /attendance/today": { body: today },
    "GET /attendance/mine?month=2026-11": { body: EMPTY_MONTH },
    "GET /attendance/corrections/mine": { body: [] },
    ...extra,
  } as Parameters<typeof mockRoutes>[0]);
}

function bodyOf(fetchMock: ReturnType<typeof mockRoutes>, key: string): unknown {
  const sent = callsTo(fetchMock, key)[0]?.[1] as RequestInit | undefined;
  return typeof sent?.body === "string" ? JSON.parse(sent.body) : undefined;
}

describe("the Reason box when checking in", () => {
  it("shows once the late time has come, has no hint text, and sends what was typed", async () => {
    setIndianTime("11:30");
    storeSession();
    const fetchMock = routes(NOT_IN, { "POST /attendance/check-in": { body: CHECKED_IN } });
    renderWithProviders(<App />, "/attendance");
    const box = await screen.findByRole("textbox", { name: "Reason for being late (optional)" });
    expect(box).not.toHaveAttribute("placeholder");
    expect(box).not.toHaveAttribute("aria-describedby");
    expect(screen.getByLabelText("Reason")).toBeInTheDocument(); // the correction form's own box is still the only one with this exact name
    await userEvent.type(box, "  Heavy traffic  ");
    await userEvent.click(screen.getByRole("button", { name: "Check in" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST /attendance/check-in")).toHaveLength(1));
    expect(bodyOf(fetchMock, "POST /attendance/check-in")).toEqual({ reason: "Heavy traffic" });
  });

  it("sends nothing extra when the box is left empty", async () => {
    setIndianTime("11:30");
    storeSession();
    const fetchMock = routes(NOT_IN, { "POST /attendance/check-in": { body: CHECKED_IN } });
    renderWithProviders(<App />, "/attendance");
    await screen.findByRole("textbox", { name: "Reason for being late (optional)" });
    await userEvent.click(screen.getByRole("button", { name: "Check in" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST /attendance/check-in")).toHaveLength(1));
    expect(bodyOf(fetchMock, "POST /attendance/check-in")).toBeUndefined();
  });

  it("is not there for someone on time, and appears from the late time itself", async () => {
    setIndianTime("10:30");
    storeSession();
    routes(NOT_IN);
    const { unmount } = renderWithProviders(<App />, "/attendance");
    await screen.findByRole("button", { name: "Check in" });
    expect(screen.queryByRole("textbox", { name: /Reason for being late/ })).not.toBeInTheDocument();
    unmount();

    setIndianTime("10:44");
    storeSession();
    routes(NOT_IN);
    const second = renderWithProviders(<App />, "/attendance");
    await screen.findByRole("button", { name: "Check in" });
    expect(screen.queryByRole("textbox", { name: /Reason for being late/ })).not.toBeInTheDocument();
    second.unmount();

    setIndianTime("10:45");
    storeSession();
    routes(NOT_IN);
    renderWithProviders(<App />, "/attendance");
    expect(await screen.findByRole("textbox", { name: "Reason for being late (optional)" })).toBeInTheDocument();
  });
});

describe("the Reason box when checking out", () => {
  it("shows before 7 PM, has no hint text, and sends what was typed", async () => {
    setIndianTime("18:30");
    storeSession();
    const fetchMock = routes(CHECKED_IN, { "POST /attendance/check-out": { body: { ...CHECKED_IN, checked_out_at: "2026-11-12T13:00:00Z" } } });
    renderWithProviders(<App />, "/attendance");
    const box = await screen.findByRole("textbox", { name: "Reason for leaving early (optional)" });
    expect(box).not.toHaveAttribute("placeholder");
    expect(screen.queryByRole("textbox", { name: /Reason for being late/ })).not.toBeInTheDocument();
    await userEvent.type(box, "Doctor appointment");
    await userEvent.click(screen.getByRole("button", { name: "Check out" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST /attendance/check-out")).toHaveLength(1));
    expect(bodyOf(fetchMock, "POST /attendance/check-out")).toEqual({ reason: "Doctor appointment" });
  });

  it("is not there at 7 PM or later", async () => {
    setIndianTime("19:00");
    storeSession();
    const fetchMock = routes(CHECKED_IN, { "POST /attendance/check-out": { body: CHECKED_IN } });
    renderWithProviders(<App />, "/attendance");
    await screen.findByRole("button", { name: "Check out" });
    expect(screen.queryByRole("textbox", { name: /Reason for/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Check out" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST /attendance/check-out")).toHaveLength(1));
    expect(bodyOf(fetchMock, "POST /attendance/check-out")).toBeUndefined();
  });

  it("is not there once the day is finished, even before 7 PM", async () => {
    setIndianTime("18:30");
    storeSession();
    routes({ ...CHECKED_IN, status: "present", can_check_out: false, checked_out_at: "2026-11-12T12:00:00Z" });
    renderWithProviders(<App />, "/attendance");
    await screen.findByTestId("today-state");
    expect(screen.queryByRole("textbox", { name: /Reason for/ })).not.toBeInTheDocument();
  });
});

describe("saved reasons", () => {
  it("are shown on today's card", async () => {
    setIndianTime("20:00");
    storeSession();
    routes({ ...CHECKED_IN, status: "present", can_check_out: false, is_late: true, checked_out_at: "2026-11-12T12:00:00Z", check_in_reason: "Heavy traffic", check_out_reason: "Doctor appointment" });
    renderWithProviders(<App />, "/attendance");
    expect(await screen.findByText("Reason for the late check-in: Heavy traffic")).toBeInTheDocument();
    expect(screen.getByText("Reason for the early check-out: Doctor appointment")).toBeInTheDocument();
  });

  it("are shown in a day's details", async () => {
    setIndianTime("20:00");
    storeSession();
    const day = { date: "2026-11-10", weekday: "Tue", status: "present", check_in_at: "2026-11-10T05:30:00Z", check_out_at: "2026-11-10T11:30:00Z", worked_minutes: 360, is_late: true, is_early_leave: true, check_in_reason: "Bus broke down", check_out_reason: "Family function", note: null };
    routes(NOT_IN, { "GET /attendance/mine?month=2026-11": { body: { ...EMPTY_MONTH, days: [day] } } });
    renderWithProviders(<App />, "/attendance");
    await userEvent.click(await screen.findByRole("button", { name: /2026-11-10 Present/ }));
    expect(screen.getByTestId("day-details")).toHaveTextContent("Reason for the late check-in: Bus broke down");
    expect(screen.getByTestId("day-details")).toHaveTextContent("Reason for the early check-out: Family function");
  });

  it("are shown to the super admin in a Reason column of the team table", async () => {
    setIndianTime("20:00");
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    const person = { emp_id: "EMP003", full_name: "Ann Employee", dept: "IT", date: "2026-11-12", weekday: "Thu", status: "present", check_in_at: "2026-11-12T06:00:00Z", check_out_at: "2026-11-12T12:00:00Z", worked_minutes: 360, is_late: true, is_early_leave: true, check_in_reason: "Heavy traffic", check_out_reason: "Doctor appointment", note: null };
    const onTime = { ...person, emp_id: "EMP004", full_name: "Bob Employee", is_late: false, is_early_leave: false, check_in_reason: null, check_out_reason: null };
    mockRoutes({ "GET /attendance/team": { body: { date: "2026-11-12", summary: SUMMARY, people: [person, onTime] } } });
    renderWithProviders(<App />, "/attendance/team");
    await screen.findByText("Ann Employee"); // the table header is there at once, the rows come with the data
    expect(screen.getByRole("columnheader", { name: "Reason" })).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    const ann = rows.find((row) => within(row).queryByText("Ann Employee"));
    const bob = rows.find((row) => within(row).queryByText("Bob Employee"));
    expect(ann).toHaveTextContent("Late: Heavy traffic");
    expect(ann).toHaveTextContent("Early out: Doctor appointment");
    expect(bob).not.toHaveTextContent("Late:");
    expect(bob).not.toHaveTextContent("Early out:");
  });

  it("are shown to HR in the team table", async () => {
    setIndianTime("20:00");
    storeSession({ role: "hr", attendanceAccess: "hr" });
    const person = { emp_id: "EMP003", full_name: "Ann Employee", dept: "IT", date: "2026-11-12", weekday: "Thu", status: "present", check_in_at: "2026-11-12T06:00:00Z", check_out_at: "2026-11-12T12:00:00Z", worked_minutes: 360, is_late: true, is_early_leave: true, check_in_reason: "Heavy traffic", check_out_reason: "Doctor appointment", note: null };
    mockRoutes({
      "GET /attendance/today": { body: NOT_IN },
      "GET /attendance/team": { body: { date: "2026-11-12", summary: SUMMARY, people: [person] } },
    });
    renderWithProviders(<App />, "/attendance/team");
    expect(await screen.findByText("Late: Heavy traffic")).toBeInTheDocument();
    expect(screen.getByText("Early out: Doctor appointment")).toBeInTheDocument();
  });
});
