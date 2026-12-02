import type { EmployeeReport } from "../api/types";
import { buildCsv, toCsvCell } from "./csv";
import { buildReportCsvRows, reportFileName } from "./reportCsv";

describe("toCsvCell", () => {
  it("leaves plain text and numbers as they are", () => {
    expect(toCsvCell("Ann")).toBe("Ann");
    expect(toCsvCell(2.5)).toBe("2.5");
    expect(toCsvCell(0)).toBe("0");
  });

  it("turns nothing into an empty cell", () => {
    expect(toCsvCell(null)).toBe("");
    expect(toCsvCell(undefined)).toBe("");
  });

  it("quotes a cell with a comma, a quote or a line break", () => {
    expect(toCsvCell("Sal, Sales")).toBe('"Sal, Sales"');
    expect(toCsvCell('The "boss"')).toBe('"The ""boss"""');
    expect(toCsvCell("two\nlines")).toBe('"two\nlines"');
  });

  it("keeps a spreadsheet from reading text as a formula", () => {
    expect(toCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(toCsvCell("+91 98765")).toBe("'+91 98765");
    expect(toCsvCell("@home")).toBe("'@home");
  });
});

describe("buildCsv", () => {
  it("starts with a byte order mark and puts every row on its own line", () => {
    expect(buildCsv([["a", "b"], [1, "c,d"]])).toBe('﻿a,b\r\n1,"c,d"\r\n');
  });
});

const REPORT: EmployeeReport = {
  start_date: "2026-11-01",
  end_date: "2026-11-12",
  working_days: 9,
  late_after: "10:15",
  office_end: "19:00",
  leave_types: [
    { code: "casual", name: "Casual Leave" },
    { code: "sick", name: "Sick Leave" },
  ],
  employees: [
    {
      emp_id: "EMP-3", full_name: "Ann Employee", dept: "IT", present_days: 6, half_days: 1, absent_days: 0, no_check_out_days: 0, wfh_days: 1,
      leave_days: { casual: 1.5 }, leave_days_total: 1.5, late_check_ins: 3, early_leaves: 1, worked_minutes: 3010,
    },
  ],
};

describe("buildReportCsvRows", () => {
  it("has one column per leave type and one line per employee", () => {
    const [header, line] = buildReportCsvRows(REPORT);
    expect(header).toEqual([
      "Employee ID", "Name", "Department", "Present days", "Half days", "Absent days", "No check-out days", "Work from home days",
      "Casual Leave taken (days)", "Sick Leave taken (days)", "Leave taken in total (days)", "Late check-ins", "Early leaves", "Hours worked",
    ]);
    expect(line).toEqual(["EMP-3", "Ann Employee", "IT", 6, 1, 0, 0, 1, 1.5, 0, 1.5, 3, 1, 50.17]);
    expect(line).toHaveLength(header!.length);
  });

  it("names the file after the period", () => {
    expect(reportFileName(REPORT)).toBe("employee-report_2026-11-01_to_2026-11-12.csv");
  });
});
