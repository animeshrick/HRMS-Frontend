import type { SuperadminAuditEntry } from "../api/types";

// The details of an entry are saved as free text by the backend, so each one is read as text and an empty value is shown as nothing.
const textOf = (value: unknown): string => (value === undefined || value === null ? "" : String(value));

/** Who or what the entry is about: the employee, or the whole company for a holiday change. */
export function auditEntrySubject(entry: SuperadminAuditEntry): string {
  return entry.target_emp_id ?? "Holiday list";
}

/** One short line saying what the super admin did, for the audit log on the Super admin page. */
export function auditEntryText(entry: SuperadminAuditEntry): string {
  const details = entry.details;
  switch (entry.action) {
    case "leave_applied": {
      const endDate = textOf(details.end_date);
      const range = endDate && endDate !== textOf(details.start_date) ? ` to ${endDate}` : "";
      return `leave applied (${textOf(details.leave_type)}, ${textOf(details.start_date)}${range})`;
    }
    case "wfh_applied": {
      const endDate = textOf(details.end_date);
      const range = endDate && endDate !== textOf(details.start_date) ? ` to ${endDate}` : "";
      return `work from home applied (${textOf(details.start_date)}${range})`;
    }
    case "attendance_set":
      return `attendance set for ${textOf(details.work_date)}`;
    case "government_id_viewed":
      return "government ID viewed";
    case "government_id_cleared":
      return "government ID cleared";
    case "holiday_added":
      return `added "${textOf(details.name)}" on ${textOf(details.holiday_date)}`;
    case "holiday_edited":
      return `changed "${textOf(details.from_name)}" (${textOf(details.from_date)}) to "${textOf(details.to_name)}" (${textOf(details.to_date)})`;
    case "holiday_removed":
      return `removed "${textOf(details.name)}" on ${textOf(details.holiday_date)}`;
    default:
      return entry.action;
  }
}
