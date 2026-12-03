import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach } from "vitest";
import { App } from "./App";
import { callsTo, mockRoutes, renderWithProviders, storeSession } from "../test/renderWithProviders";

afterEach(() => vi.unstubAllGlobals());

const LEAVE = (id: number, name: string, empId: string) => ({
  id, emp_id: empId, full_name: name, leave_type: "casual", description: "Casual Leave: 03 Dec to 04 Dec (2 days)", reason: "Family function",
  has_document: false, requested_at: "2026-11-28T05:00:00+00:00",
});
const WFH = (id: number, name: string, empId: string) => ({
  id, emp_id: empId, full_name: name, description: "Work From Home: 03 Dec to 04 Dec (2 days)", reason: "Plumber visit", requested_at: "2026-11-28T05:00:00+00:00",
});
const CORRECTION = (id: number, name: string, empId: string, overrides = {}) => ({
  id, employee_id: id, emp_id: empId, full_name: name, dept: "IT", work_date: "2026-11-27", requested_check_in: "2026-11-27T04:20:00+00:00",
  requested_check_out: "2026-11-27T13:30:00+00:00", current_check_in_at: null, current_check_out_at: null, reason: "Forgot to check in", status: "pending",
  decided_at: null, decision_note: null, created_at: "2026-11-28T06:00:00+00:00", ...overrides,
});

const BASE_ROUTES = {
  "GET /celebrations": { body: [] },
  "GET /leave/approvals": { body: [] },
  "GET /attendance/corrections/inbox": { body: [] },
};

function openHomeAsSuperAdmin(routes = {}) {
  storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
  const fetchMock = mockRoutes({ ...BASE_ROUTES, ...routes });
  renderWithProviders(<App />, "/home");
  return fetchMock;
}

describe("super admin Home: waiting requests", () => {
  it("shows each waiting leave request as a card that opens the Leave approvals page", async () => {
    openHomeAsSuperAdmin({ "GET /leave/approvals": { body: [LEAVE(1, "Ann Employee", "EMP-3"), LEAVE(2, "Sal Sales", "EMP-4")] } });
    const section = within(await screen.findByRole("region", { name: "Leave requests" }));
    expect(await section.findByText("2 waiting")).toBeInTheDocument();
    const card = section.getByRole("link", { name: /Ann Employee \(EMP-3\)/ });
    expect(card).toHaveAttribute("href", "/approvals");
    expect(card).toHaveTextContent("Casual Leave: 03 Dec to 04 Dec (2 days)");
    expect(card).toHaveTextContent("Reason: Family function");
    expect(section.getByRole("link", { name: /Sal Sales \(EMP-4\)/ })).toHaveAttribute("href", "/approvals");
    expect(section.queryByRole("link", { name: /View all/ })).not.toBeInTheDocument();
  });

  it("shows each waiting work from home request as a card that opens the Approvals page, apart from the leave requests", async () => {
    openHomeAsSuperAdmin({ "GET /wfh/approvals": { body: [WFH(5, "Ann Employee", "EMP-3")] } });
    const section = within(await screen.findByRole("region", { name: "Work from home requests" }));
    expect(await section.findByText("1 waiting")).toBeInTheDocument();
    const card = section.getByRole("link", { name: /Ann Employee \(EMP-3\)/ });
    expect(card).toHaveAttribute("href", "/approvals");
    expect(card).toHaveTextContent("Work From Home: 03 Dec to 04 Dec (2 days)");
    expect(card).toHaveTextContent("Reason: Plumber visit");
    // the leave section is a different list and stays empty
    expect(await within(screen.getByRole("region", { name: "Leave requests" })).findByText("Nothing is waiting.")).toBeInTheDocument();
  });

  it("shows each waiting attendance correction as a card that opens Team attendance", async () => {
    openHomeAsSuperAdmin({ "GET /attendance/corrections/inbox": { body: [CORRECTION(7, "Ann Employee", "EMP-3")] } });
    const section = within(await screen.findByRole("region", { name: "Attendance corrections" }));
    expect(await section.findByText("1 waiting")).toBeInTheDocument();
    const card = section.getByRole("link", { name: /Ann Employee \(EMP-3\)/ });
    expect(card).toHaveAttribute("href", "/attendance/team");
    expect(card).toHaveTextContent("Fri, 27 Nov: In 9:50 AM, Out 7:00 PM"); // India time
    expect(card).toHaveTextContent("Reason: Forgot to check in");
  });

  it("shows only what was asked for when a correction has just a check-out time", async () => {
    openHomeAsSuperAdmin({ "GET /attendance/corrections/inbox": { body: [CORRECTION(8, "Sal Sales", "EMP-4", { requested_check_in: null })] } });
    const card = await screen.findByRole("link", { name: /Sal Sales \(EMP-4\)/ });
    expect(card).toHaveTextContent("Fri, 27 Nov: Out 7:00 PM");
    expect(card).not.toHaveTextContent("In ");
  });

  it("says nothing is waiting in each section when both lists are empty", async () => {
    openHomeAsSuperAdmin();
    const leave = within(await screen.findByRole("region", { name: "Leave requests" }));
    const corrections = within(screen.getByRole("region", { name: "Attendance corrections" }));
    expect(await leave.findByText("Nothing is waiting.")).toBeInTheDocument();
    expect(await corrections.findByText("Nothing is waiting.")).toBeInTheDocument();
    expect(screen.queryByText(/\d+ waiting/)).not.toBeInTheDocument();
  });

  it("shows four cards and a View all link when more are waiting, in the order of the full page", async () => {
    const many = [1, 2, 3, 4, 5, 6].map((number) => LEAVE(number, `Person ${number}`, `EMP-${number}`));
    openHomeAsSuperAdmin({ "GET /leave/approvals": { body: many }, "GET /attendance/corrections/inbox": { body: [CORRECTION(1, "Ann Employee", "EMP-3")] } });
    const section = within(await screen.findByRole("region", { name: "Leave requests" }));
    expect(await section.findByText("6 waiting")).toBeInTheDocument();
    const names = section.getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(names).toHaveLength(4);
    expect(names[0]).toContain("Person 1");
    expect(names[3]).toContain("Person 4");
    expect(section.queryByText(/Person 5/)).not.toBeInTheDocument();
    expect(section.getByRole("link", { name: "View all 6" })).toHaveAttribute("href", "/approvals");
    // the other section is not affected
    expect(within(screen.getByRole("region", { name: "Attendance corrections" })).queryByRole("link", { name: /View all/ })).not.toBeInTheDocument();
  });

  it("opens the full page when a card is clicked", async () => {
    openHomeAsSuperAdmin({ "GET /leave/approvals": { body: [LEAVE(1, "Ann Employee", "EMP-3")] } });
    await userEvent.click(await screen.findByRole("link", { name: /Ann Employee \(EMP-3\)/ }));
    expect(await screen.findByRole("heading", { name: "Leave approvals" })).toBeInTheDocument();
  });

  it("replaces the small Waiting for you box and has no stats row of its own", async () => {
    openHomeAsSuperAdmin();
    await screen.findByRole("region", { name: "Leave requests" });
    expect(screen.queryByText("Waiting for you")).not.toBeInTheDocument();
    expect(screen.queryByText("Leave left this year")).not.toBeInTheDocument();
  });

  it("reads each list once, because the layout already reads the same two lists", async () => {
    const fetchMock = openHomeAsSuperAdmin();
    await screen.findByRole("region", { name: "Leave requests" });
    await within(screen.getByRole("region", { name: "Leave requests" })).findByText("Nothing is waiting.");
    expect(callsTo(fetchMock, "GET /leave/approvals")).toHaveLength(1);
    expect(callsTo(fetchMock, "GET /attendance/corrections/inbox")).toHaveLength(1);
    expect(callsTo(fetchMock, "GET /wfh/approvals")).toHaveLength(1);
  });
});

describe("Home for everyone else", () => {
  it("does not show the two request sections to HR", async () => {
    storeSession({ role: "hr", attendanceAccess: "hr" });
    mockRoutes({ ...BASE_ROUTES, "GET /leave/balances": { body: [] }, "GET /attendance/mine?month=2026-12": { body: { summary: { present: 0, half_day: 0, late_days: 0 }, days: [] } } });
    renderWithProviders(<App />, "/home");
    expect(await screen.findByRole("heading", { name: /^Good (morning|afternoon|evening),/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Leave requests" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Work from home requests" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Attendance corrections" })).not.toBeInTheDocument();
  });

  it("does not show the two request sections to an employee", async () => {
    storeSession({ role: "employee", attendanceAccess: "employee" });
    mockRoutes({ ...BASE_ROUTES, "GET /leave/balances": { body: [] }, "GET /attendance/mine?month=2026-12": { body: { summary: { present: 0, half_day: 0, late_days: 0 }, days: [] } } });
    renderWithProviders(<App />, "/home");
    expect(await screen.findByRole("heading", { name: /^Good (morning|afternoon|evening),/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Leave requests" })).not.toBeInTheDocument();
  });
});
