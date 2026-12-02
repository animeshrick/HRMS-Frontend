import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach } from "vitest";
import { App } from "./App";
import { callsTo, mockRoutes, renderWithProviders, storeSession } from "../test/renderWithProviders";

// "Today" is 30 Nov 2026 in Indian time. Only Date is faked, so waiting for the page to load still works.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T06:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const GANDHI_JAYANTI = { holiday_date: "2026-10-02", name: "Gandhi Jayanti" };
const CHRISTMAS = { holiday_date: "2026-12-25", name: "Christmas" };
const REPUBLIC_DAY = { holiday_date: "2027-01-26", name: "Republic Day" };

const ROUTES = {
  "GET /attendance/today": { body: { work_date: "2026-11-30", day_note: null, checked_in_at: null, checked_out_at: null, status: "not_checked_in", is_late: false, is_early_leave: false, worked_minutes: null, can_check_in: true, can_check_out: false, office_start: "10:00", office_end: "19:00", late_after: "10:15", network_check_enabled: false } },
  "GET /superadmin/employees": { body: [] },
  "GET /superadmin/leave-types": { body: [] },
  "GET /superadmin/audit-log": { body: [] },
  "GET /superadmin/whatsapp-numbers": { body: [] },
};

/** The page with a holiday list that really changes when the super admin saves, like the server does. */
function openPageWithHolidays(startingHolidays = [GANDHI_JAYANTI, CHRISTMAS, REPUBLIC_DAY], extraRoutes = {}) {
  storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
  let holidays = [...startingHolidays];
  const fetchMock = mockRoutes({
    ...ROUTES,
    "GET /holidays": () => ({ body: holidays }),
    "POST /superadmin/holidays": ({ body }) => {
      const added = body as { holiday_date: string; name: string };
      holidays = [...holidays, added];
      return { body: { message: `${added.name} was added on ${added.holiday_date}.`, holiday: added } };
    },
    "POST /superadmin/holidays/2026-12-25": ({ body }) => {
      const changed = body as { holiday_date: string; name: string };
      holidays = holidays.map((holiday) => (holiday.holiday_date === "2026-12-25" ? changed : holiday));
      return { body: { message: `${changed.name} is now on ${changed.holiday_date}.`, holiday: changed } };
    },
    "DELETE /superadmin/holidays/2026-12-25": () => {
      holidays = holidays.filter((holiday) => holiday.holiday_date !== "2026-12-25");
      return { body: { message: "Christmas on 2026-12-25 was removed." } };
    },
    ...extraRoutes,
  });
  renderWithProviders(<App />, "/superadmin");
  return fetchMock;
}

async function findHolidayCard() {
  return within(await screen.findByRole("region", { name: "Company holidays" }));
}

describe("company holidays card", () => {
  it("lists the holidays in date order and marks the ones that are over", async () => {
    // Out of date order on purpose: the card sorts them.
    openPageWithHolidays([REPUBLIC_DAY, CHRISTMAS, GANDHI_JAYANTI]);
    const card = await findHolidayCard();
    const rows = await card.findAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Gandhi Jayanti");
    expect(rows[0]).toHaveTextContent("Fri, 02 Oct 2026");
    expect(rows[0]).toHaveTextContent("Past");
    expect(rows[1]).toHaveTextContent("Christmas");
    expect(rows[1]).not.toHaveTextContent("Past");
    expect(rows[2]).toHaveTextContent("Republic Day");
    expect(card.getByRole("button", { name: "Edit Christmas" })).toBeInTheDocument();
    expect(card.getByRole("button", { name: "Remove Christmas" })).toBeInTheDocument();
  });

  it("says so when there are no holidays yet", async () => {
    openPageWithHolidays([]);
    const card = await findHolidayCard();
    expect(await card.findByText("No holidays have been added yet.")).toBeInTheDocument();
  });

  it("adds a holiday, clears the form and shows the new holiday", async () => {
    const fetchMock = openPageWithHolidays();
    const card = await findHolidayCard();
    const addButton = await card.findByRole("button", { name: "Add holiday" });
    expect(addButton).toBeDisabled(); // needs both a date and a name

    await userEvent.type(card.getByLabelText("Holiday date"), "2027-03-14");
    expect(addButton).toBeDisabled();
    await userEvent.type(card.getByLabelText("Holiday name"), "  Holi ");
    expect(addButton).toBeEnabled();
    await userEvent.click(addButton);

    expect(await card.findByText("Holi")).toBeInTheDocument();
    expect(callsTo(fetchMock, "POST /superadmin/holidays")).toHaveLength(1);
    expect(JSON.parse(String(callsTo(fetchMock, "POST /superadmin/holidays")[0]![1].body))).toEqual({ holiday_date: "2027-03-14", name: "Holi" });
    expect(card.getByLabelText("Holiday date")).toHaveValue("");
    expect(card.getByLabelText("Holiday name")).toHaveValue("");
    expect(await screen.findByText("Holi was added on 2027-03-14.")).toBeInTheDocument(); // the toast
  });

  it("shows the server's reason when a holiday cannot be added", async () => {
    openPageWithHolidays(undefined, {
      "POST /superadmin/holidays": { status: 409, body: { detail: "2026-12-25 already has a holiday (Christmas). Edit that one instead." } },
    });
    const card = await findHolidayCard();
    await userEvent.type(await card.findByLabelText("Holiday date"), "2026-12-25");
    await userEvent.type(card.getByLabelText("Holiday name"), "Xmas");
    await userEvent.click(card.getByRole("button", { name: "Add holiday" }));
    expect(await card.findByRole("alert")).toHaveTextContent("2026-12-25 already has a holiday (Christmas). Edit that one instead.");
    expect(card.getByLabelText("Holiday name")).toHaveValue("Xmas"); // what was typed stays, so it can be fixed
  });

  it("renames and moves a holiday", async () => {
    const fetchMock = openPageWithHolidays();
    const card = await findHolidayCard();
    await userEvent.click(await card.findByRole("button", { name: "Edit Christmas" }));

    const row = within(card.getByRole("button", { name: "Save" }).closest("li")!);
    expect(row.getByLabelText("Holiday date")).toHaveValue("2026-12-25");
    expect(row.getByLabelText("Holiday name")).toHaveValue("Christmas");
    fireEvent.change(row.getByLabelText("Holiday date"), { target: { value: "2026-12-24" } });
    await userEvent.clear(row.getByLabelText("Holiday name"));
    await userEvent.type(row.getByLabelText("Holiday name"), "Christmas Eve");
    await userEvent.click(row.getByRole("button", { name: "Save" }));

    expect(await card.findByText("Christmas Eve")).toBeInTheDocument();
    expect(card.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(JSON.parse(String(callsTo(fetchMock, "POST /superadmin/holidays/2026-12-25")[0]![1].body))).toEqual({ holiday_date: "2026-12-24", name: "Christmas Eve" });
  });

  it("cancels an edit without saving", async () => {
    const fetchMock = openPageWithHolidays();
    const card = await findHolidayCard();
    await userEvent.click(await card.findByRole("button", { name: "Edit Christmas" }));
    await userEvent.click(card.getByRole("button", { name: "Cancel" }));
    expect(card.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, "POST /superadmin/holidays/2026-12-25")).toHaveLength(0);
  });

  it("asks before removing, then removes the holiday", async () => {
    const fetchMock = openPageWithHolidays();
    const card = await findHolidayCard();
    await userEvent.click(await card.findByRole("button", { name: "Remove Christmas" }));
    expect(card.getByText("Remove Christmas from the holiday list?")).toBeInTheDocument();
    expect(callsTo(fetchMock, "DELETE /superadmin/holidays/2026-12-25")).toHaveLength(0); // nothing is removed before "yes"

    await userEvent.click(card.getByRole("button", { name: "Yes, remove" }));
    await waitFor(() => expect(card.queryByText("Christmas")).not.toBeInTheDocument());
    expect(callsTo(fetchMock, "DELETE /superadmin/holidays/2026-12-25")).toHaveLength(1);
    expect(card.getByText("Republic Day")).toBeInTheDocument();
  });

  it("keeps the holiday when the removal is cancelled", async () => {
    const fetchMock = openPageWithHolidays();
    const card = await findHolidayCard();
    await userEvent.click(await card.findByRole("button", { name: "Remove Christmas" }));
    await userEvent.click(card.getByRole("button", { name: "Cancel" }));
    expect(card.getByText("Christmas")).toBeInTheDocument();
    expect(card.queryByRole("button", { name: "Yes, remove" })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, "DELETE /superadmin/holidays/2026-12-25")).toHaveLength(0);
  });

  it("reads the holidays and the audit log again after a change", async () => {
    const fetchMock = openPageWithHolidays();
    const card = await findHolidayCard();
    await userEvent.click(await card.findByRole("button", { name: "Remove Christmas" }));
    expect(callsTo(fetchMock, "GET /superadmin/audit-log")).toHaveLength(1);
    const holidayReadsBefore = callsTo(fetchMock, "GET /holidays").length;
    await userEvent.click(card.getByRole("button", { name: "Yes, remove" }));
    await waitFor(() => expect(callsTo(fetchMock, "GET /superadmin/audit-log")).toHaveLength(2));
    expect(callsTo(fetchMock, "GET /holidays").length).toBeGreaterThan(holidayReadsBefore);
  });
});

describe("audit log lines", () => {
  it("describes holiday changes, which belong to the company and not to an employee, next to the older kinds", async () => {
    const log = [
      { id: 6, actor_emp_id: "EMP-8", target_emp_id: null, action: "holiday_removed", details: { holiday_date: "2026-12-25", name: "Christmas" }, created_at: "2026-11-30T05:00:00+00:00" },
      { id: 5, actor_emp_id: "EMP-8", target_emp_id: null, action: "holiday_edited", details: { from_date: "2026-12-25", from_name: "Christmas", to_date: "2026-12-24", to_name: "Christmas Eve" }, created_at: "2026-11-30T04:00:00+00:00" },
      { id: 4, actor_emp_id: "EMP-8", target_emp_id: null, action: "holiday_added", details: { holiday_date: "2027-03-14", name: "Holi" }, created_at: "2026-11-30T03:00:00+00:00" },
      { id: 3, actor_emp_id: "EMP-8", target_emp_id: "EMP-3", action: "government_id_cleared", details: { id_type: "aadhaar" }, created_at: "2026-11-29T05:00:00+00:00" },
      { id: 2, actor_emp_id: "EMP-8", target_emp_id: "EMP-3", action: "leave_applied", details: { leave_type: "casual", start_date: "2026-11-02", end_date: "2026-11-03" }, created_at: "2026-11-28T05:00:00+00:00" },
      { id: 1, actor_emp_id: "EMP-8", target_emp_id: "EMP-3", action: "attendance_set", details: { work_date: "2026-11-10" }, created_at: "2026-11-27T05:00:00+00:00" },
    ];
    openPageWithHolidays(undefined, { "GET /superadmin/audit-log": { body: log } });
    const audit = within(await screen.findByRole("region", { name: "Audit log" }));
    const lines = await audit.findAllByRole("listitem");
    expect(lines).toHaveLength(6);
    expect(lines[0]).toHaveTextContent('Holiday list removed "Christmas" on 2026-12-25');
    expect(lines[1]).toHaveTextContent('Holiday list changed "Christmas" (2026-12-25) to "Christmas Eve" (2026-12-24)');
    expect(lines[2]).toHaveTextContent('Holiday list added "Holi" on 2027-03-14');
    expect(lines[3]).toHaveTextContent("EMP-3 government ID cleared");
    expect(lines[4]).toHaveTextContent("EMP-3 leave applied (casual, 2026-11-02 to 2026-11-03)");
    expect(lines[5]).toHaveTextContent("EMP-3 attendance set for 2026-11-10");
  });
});
