// Super admin only: every employee's attendance, leave taken, late check-ins and early leaves for one period.
// The backend decides who may read it (GET /superadmin/employee-report); the route guard only hides the page.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getPersonMonth } from "../api/attendance";
import { getEmployeeReport } from "../api/superadmin";
import type { EmployeeReport } from "../api/types";
import { useAuth } from "../app/AuthContext";
import { ErrorMessage } from "../components/ErrorMessage";
import { Loading } from "../components/Loading";
import { MonthTable } from "../components/MonthTable";
import { BUTTON_QUIET, Card, CardTitle, INPUT, PageHeader } from "../components/ui";
import { buildCsv, downloadCsvFile } from "../lib/csv";
import { describeError } from "../lib/errors";
import { buildReportCsvRows, reportFileName } from "../lib/reportCsv";
import { companyToday, firstOfMonth, formatDayLabel, formatMinutes, previousMonth } from "../lib/time";

/** "10:15" -> "10:15 AM" and "19:00" -> "7:00 PM" (the clock the people here read). */
function formatClockText(clock: string): string {
  const [hourText = "0", minuteText = "00"] = clock.split(":");
  const hour = Number(hourText);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${minuteText} ${hour >= 12 ? "PM" : "AM"}`;
}

/** "Casual Leave 2, Sick Leave 0.5" for the line under the total. Empty when no leave was taken. */
function describeLeaveDays(report: EmployeeReport, leaveDays: Record<string, number>): string {
  return report.leave_types
    .filter((leaveType) => leaveDays[leaveType.code])
    .map((leaveType) => `${leaveType.name} ${leaveDays[leaveType.code]}`)
    .join(", ");
}

/** A count shows in colour only when it is not zero, so the people to look at stand out. */
function Count({ value, tone }: { value: number; tone?: "warn" | "bad" }) {
  const colour = value > 0 && tone ? (tone === "bad" ? "text-bad font-medium" : "text-warn font-medium") : "";
  return <span className={colour}>{value}</span>;
}

export function ReportsPage() {
  const { session } = useAuth();
  const token = session!.accessToken;
  const today = companyToday();
  const [startDate, setStartDate] = useState(firstOfMonth(today));
  const [endDate, setEndDate] = useState(today);
  const [openPerson, setOpenPerson] = useState<string | null>(null);

  const isPeriodValid = startDate !== "" && endDate !== "" && startDate <= endDate;
  const reportQuery = useQuery({
    queryKey: ["employee-report", startDate, endDate],
    queryFn: () => getEmployeeReport(token, startDate, endDate),
    enabled: isPeriodValid,
    retry: false, // the app never retries a failed call (see main.tsx); stated here so the error shows at once in the tests too
  });
  const report = reportQuery.data;
  const monthToOpen = (report?.end_date ?? endDate).slice(0, 7);
  const personQuery = useQuery({
    queryKey: ["employee-report-person", openPerson, monthToOpen],
    queryFn: () => getPersonMonth(token, openPerson!, monthToOpen),
    enabled: openPerson !== null,
  });

  function choosePeriod(start: string, end: string) {
    setStartDate(start);
    setEndDate(end);
    setOpenPerson(null);
  }

  function downloadReport() {
    if (report) {
      downloadCsvFile(reportFileName(report), buildCsv(buildReportCsvRows(report)));
    }
  }

  return (
    <div className="page page-wide">
      <PageHeader
        title="Employee report"
        subtitle="Attendance, leave taken, late check-ins and early leaves for every employee."
        actions={
          <button type="button" className="btn btn-primary" disabled={!report} onClick={downloadReport}>
            Download CSV
          </button>
        }
      />

      <Card label="Period">
        <CardTitle>Period</CardTitle>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-ink-2">From</span>
            <input type="date" value={startDate} max={today} onChange={(event) => choosePeriod(event.target.value, endDate)} className={INPUT} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-ink-2">To</span>
            <input type="date" value={endDate} max={today} onChange={(event) => choosePeriod(startDate, event.target.value)} className={INPUT} />
          </label>
          <button type="button" className={BUTTON_QUIET} onClick={() => choosePeriod(firstOfMonth(today), today)}>
            This month
          </button>
          <button type="button" className={BUTTON_QUIET} onClick={() => choosePeriod(previousMonth(today).start, previousMonth(today).end)}>
            Last month
          </button>
        </div>
        {!isPeriodValid && <p className="mt-3 text-sm text-bad">Choose a start date that is on or before the end date.</p>}
      </Card>

      <Card label="Report">
        {reportQuery.isError && <ErrorMessage message={describeError(reportQuery.error)} />}
        {reportQuery.isPending && isPeriodValid && <Loading fill="inline" label="Loading the report" delayMilliseconds={300} />}
        {report && (
          <>
            <p className="mb-1 text-sm text-ink-2">
              {formatDayLabel(report.start_date)} to {formatDayLabel(report.end_date)}, {report.working_days} working days.
            </p>
            <p className="mb-3 text-sm text-ink-3">
              Late means checking in after {formatClockText(report.late_after)}. Early leave means checking out before {formatClockText(report.office_end)}.
            </p>
            {report.employees.length === 0 && <p className="text-sm text-ink-3">No employee has attendance in this period.</p>}
            {report.employees.length > 0 && (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Employee report table">
                <table className="w-full min-w-[48rem] text-left text-sm">
                  <thead className="text-ink-3">
                    <tr>
                      <th className="py-1 pr-3">Employee</th>
                      <th className="pr-3 text-center">Present</th>
                      <th className="pr-3 text-center">Half day</th>
                      <th className="pr-3 text-center">Absent</th>
                      <th className="pr-3 text-center">No check-out</th>
                      <th className="pr-3 text-center">WFH</th>
                      <th className="pr-3">Leave taken</th>
                      <th className="pr-3 text-center">Late</th>
                      <th className="pr-3 text-center">Early leave</th>
                      <th>Hours worked</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.employees.map((employee) => (
                      <tr key={employee.emp_id} className="border-t border-line align-top">
                        <td className="py-1 pr-3">
                          <button type="button" className="text-brand-text hover:underline" onClick={() => setOpenPerson(openPerson === employee.emp_id ? null : employee.emp_id)}>
                            {employee.full_name}
                          </button>
                          <span className="ml-1 text-xs text-ink-3">{employee.emp_id}</span>
                          {employee.dept && <p className="text-xs text-ink-3">{employee.dept}</p>}
                        </td>
                        <td className="pr-3 text-center">{employee.present_days}</td>
                        <td className="pr-3 text-center">{employee.half_days}</td>
                        <td className="pr-3 text-center">
                          <Count value={employee.absent_days} tone="bad" />
                        </td>
                        <td className="pr-3 text-center">
                          <Count value={employee.no_check_out_days} tone="bad" />
                        </td>
                        <td className="pr-3 text-center">{employee.wfh_days}</td>
                        <td className="pr-3">
                          {employee.leave_days_total}
                          {employee.leave_days_total > 0 && <p className="text-xs text-ink-3">{describeLeaveDays(report, employee.leave_days)}</p>}
                        </td>
                        <td className="pr-3 text-center">
                          <Count value={employee.late_check_ins} tone="warn" />
                        </td>
                        <td className="pr-3 text-center">
                          <Count value={employee.early_leaves} tone="warn" />
                        </td>
                        <td className="whitespace-nowrap">{formatMinutes(employee.worked_minutes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>

      {openPerson && (
        <Card label="Person month">
          {personQuery.isPending && <Loading fill="inline" label="Loading the month" delayMilliseconds={300} />}
          {personQuery.isError && <ErrorMessage message={describeError(personQuery.error)} />}
          {personQuery.data && (
            <>
              <CardTitle>
                {personQuery.data.full_name} ({personQuery.data.emp_id}), {personQuery.data.month}
              </CardTitle>
              <MonthTable month={personQuery.data} />
            </>
          )}
        </Card>
      )}
    </div>
  );
}
