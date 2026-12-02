import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach } from "vitest";
import { companyToday, firstOfMonth, previousMonth } from "../lib/time";
import { callsTo, mockRoutes, renderWithProviders, storeSession } from "../test/renderWithProviders";
import { App } from "./App";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TODAY = companyToday();
const THIS_MONTH_KEY = `GET /superadmin/employee-report?start_date=${firstOfMonth(TODAY)}&end_date=${TODAY}`;

const EMPLOYEE_ROW = {
  emp_id: "EMP-3", full_name: "Ann Employee", dept: "IT", present_days: 6, half_days: 1, absent_days: 0, no_check_out_days: 0, wfh_days: 1,
  leave_days: { casual: 2 }, leave_days_total: 2, late_check_ins: 3, early_leaves: 1, worked_minutes: 3000,
};
const REPORT = {
  start_date: firstOfMonth(TODAY),
  end_date: TODAY,
  working_days: 9,
  late_after: "10:15",
  office_end: "19:00",
  leave_types: [
    { code: "casual", name: "Casual Leave" },
    { code: "sick", name: "Sick Leave" },
  ],
  employees: [
    EMPLOYEE_ROW,
    { ...EMPLOYEE_ROW, emp_id: "EMP-4", full_name: "Sal, Sales", dept: "Sales", late_check_ins: 0, early_leaves: 0, leave_days: {}, leave_days_total: 0, worked_minutes: 600 },
  ],
};
const EMPTY_SUMMARY = {
  present: 0, half_day: 0, absent: 0, incomplete: 0, on_leave: 0, wfh: 0, holiday: 0, weekend: 0, checked_in: 0, not_checked_in: 0,
  late_days: 0, early_leave_days: 0, worked_minutes: 0,
};

function signInAsSuperadmin() {
  storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
}

/** Catches the file the page hands to the browser: its name and its text. */
function captureDownload() {
  const downloads: { fileName: string; blob: Blob }[] = [];
  const createObjectUrl = vi.fn((blob: Blob) => {
    downloads.push({ fileName: "", blob });
    return "blob:report";
  });
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: createObjectUrl, revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads[downloads.length - 1]!.fileName = this.download;
  });
  return downloads;
}

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}

describe("employee report page", () => {
  it("is shown only to the super admin", async () => {
    storeSession({ role: "hr", attendanceAccess: "hr" });
    mockRoutes({});
    renderWithProviders(<App />, "/reports");
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the super admin can open this page.");
    expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
  });

  it("is in the menu for the super admin and shows this month by default", async () => {
    signInAsSuperadmin();
    const fetchMock = mockRoutes({ [THIS_MONTH_KEY]: { body: REPORT } });
    renderWithProviders(<App />, "/reports");
    expect((await screen.findAllByRole("link", { name: "Reports" })).length).toBeGreaterThan(0);
    expect(await screen.findByRole("button", { name: "Ann Employee" })).toBeInTheDocument();
    expect(callsTo(fetchMock, THIS_MONTH_KEY)).toHaveLength(1);
    expect(screen.getByText(/Late means checking in after 10:15 AM\./)).toBeInTheDocument();
    expect(screen.getByText(/Early leave means checking out before 7:00 PM\./)).toBeInTheDocument();
  });

  it("shows the counts of each employee", async () => {
    signInAsSuperadmin();
    mockRoutes({ [THIS_MONTH_KEY]: { body: REPORT } });
    renderWithProviders(<App />, "/reports");
    const row = within(await screen.findByRole("row", { name: /Ann Employee/ }));
    expect(row.getByText("Casual Leave 2")).toBeInTheDocument();
    expect(row.getByText("50h 00m")).toBeInTheDocument();
    expect(row.getByText("3")).toBeInTheDocument(); // late check-ins
  });

  it("reads another period when Last month is chosen", async () => {
    signInAsSuperadmin();
    const lastMonth = previousMonth(TODAY);
    const lastMonthKey = `GET /superadmin/employee-report?start_date=${lastMonth.start}&end_date=${lastMonth.end}`;
    const fetchMock = mockRoutes({ [THIS_MONTH_KEY]: { body: REPORT }, [lastMonthKey]: { body: { ...REPORT, start_date: lastMonth.start, end_date: lastMonth.end } } });
    renderWithProviders(<App />, "/reports");
    await screen.findByRole("button", { name: "Ann Employee" });
    await userEvent.click(screen.getByRole("button", { name: "Last month" }));
    await waitFor(() => expect(callsTo(fetchMock, lastMonthKey)).toHaveLength(1));
  });

  it("does not ask the backend for a start date after the end date", async () => {
    signInAsSuperadmin();
    const fetchMock = mockRoutes({ [THIS_MONTH_KEY]: { body: REPORT } });
    renderWithProviders(<App />, "/reports");
    await screen.findByRole("button", { name: "Ann Employee" });
    await userEvent.clear(screen.getByLabelText("From"));
    expect(await screen.findByText("Choose a start date that is on or before the end date.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/superadmin/employee-report"))).toHaveLength(1);
  });

  it("downloads the report as a CSV file", async () => {
    signInAsSuperadmin();
    mockRoutes({ [THIS_MONTH_KEY]: { body: REPORT } });
    const downloads = captureDownload();
    renderWithProviders(<App />, "/reports");
    await screen.findByRole("button", { name: "Ann Employee" });
    await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));

    expect(downloads).toHaveLength(1);
    expect(downloads[0]!.fileName).toBe(`employee-report_${firstOfMonth(TODAY)}_to_${TODAY}.csv`);
    const csvText = await readBlobText(downloads[0]!.blob);
    expect(csvText).toContain("Employee ID,Name,Department,Present days");
    expect(csvText).toContain("Casual Leave taken (days),Sick Leave taken (days)");
    expect(csvText).toContain('EMP-4,"Sal, Sales",Sales');
  });

  it("cannot download before the report has loaded", async () => {
    signInAsSuperadmin();
    mockRoutes({ [THIS_MONTH_KEY]: { status: 500, body: { detail: "The report could not be built." } } });
    renderWithProviders(<App />, "/reports");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
  });

  it("opens the month of one employee", async () => {
    signInAsSuperadmin();
    const month = TODAY.slice(0, 7);
    mockRoutes({
      [THIS_MONTH_KEY]: { body: REPORT },
      [`GET /attendance/person/EMP-3?month=${month}`]: { body: { emp_id: "EMP-3", full_name: "Ann Employee", month, days: [], summary: EMPTY_SUMMARY } },
    });
    renderWithProviders(<App />, "/reports");
    await userEvent.click(await screen.findByRole("button", { name: "Ann Employee" }));
    expect(await screen.findByText(`Ann Employee (EMP-3), ${month}`)).toBeInTheDocument();
  });
});
