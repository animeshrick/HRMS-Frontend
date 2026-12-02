// The rows of the employee report as they appear in the downloaded CSV file.
import type { EmployeeReport } from "../api/types";

/** The header line, then one line per employee. Leave taken has one column per leave type, then the total. */
export function buildReportCsvRows(report: EmployeeReport): (string | number)[][] {
  const header = [
    "Employee ID",
    "Name",
    "Department",
    "Present days",
    "Half days",
    "Absent days",
    "No check-out days",
    "Work from home days",
    ...report.leave_types.map((leaveType) => `${leaveType.name} taken (days)`),
    "Leave taken in total (days)",
    "Late check-ins",
    "Early leaves",
    "Hours worked",
  ];
  const lines = report.employees.map((employee) => [
    employee.emp_id,
    employee.full_name,
    employee.dept ?? "",
    employee.present_days,
    employee.half_days,
    employee.absent_days,
    employee.no_check_out_days,
    employee.wfh_days,
    ...report.leave_types.map((leaveType) => employee.leave_days[leaveType.code] ?? 0),
    employee.leave_days_total,
    employee.late_check_ins,
    employee.early_leaves,
    Math.round((employee.worked_minutes / 60) * 100) / 100,
  ]);
  return [header, ...lines];
}

/** "employee-report_2026-11-01_to_2026-11-12.csv" */
export function reportFileName(report: EmployeeReport): string {
  return `employee-report_${report.start_date}_to_${report.end_date}.csv`;
}
