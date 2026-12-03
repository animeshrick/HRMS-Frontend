// The shapes of the requests and replies of the FastAPI backend (app/main.py).
// Later these can be generated from http://127.0.0.1:8000/openapi.json with the openapi-typescript tool.

export type Role = "employee" | "hr" | "ceo" | "pm" | "superadmin";

export interface LoginRequest {
  emp_id: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  must_change_password: boolean;
  // The second one-time step: submit a government ID (Aadhaar or PAN) before the rest of the app opens.
  must_submit_government_id: boolean;
  role: Role;
  full_name: string;
  emp_id: string;
  attendance_access: AttendanceAccess;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface MessageResponse {
  message: string;
}

export interface ChatSource {
  number: number;
  chunk_id: string;
  doc_id: string;
  title?: string | null;
  section?: string | null;
  version?: string | number | null;
  effective_date?: string | null;
}

export interface PendingAction {
  id: number;
  action_type: "apply_leave" | "cancel_leave";
  summary: string;
  allows_document: boolean; // true: the employee may upload an optional document before replying yes
  expires_at: string;
}

export interface ChatResponse {
  question: string;
  rewritten_question: string;
  answer: string;
  answerable: boolean;
  sources: ChatSource[];
  pending_action: PendingAction | null;
  asked_at?: string | null; // exact time (UTC) the question was saved
  answered_at?: string | null; // exact time (UTC) the answer was saved
}

/** The logged-in employee's own details (GET /me/profile). A value is null when it is not recorded. */
export interface MyProfile {
  emp_id: string;
  full_name: string;
  role: Role;
  dept: string | null;
  /** The job title (for example "Sales Executive"). Shown as the department when dept is empty. Missing from an older backend. */
  job_summary?: string | null;
  email: string | null;
  phone: string | null;
  gender: string | null;
  date_of_joining: string | null;
  date_of_birth: string | null;
  address: string | null;
  emergency_contact: string | null;
  manager_name: string | null;
  is_active: boolean;
  /** Public photo URL from the employee table. Missing or null when no photo is stored. */
  image?: string | null;
}

/** One saved message from /chat/history (a question or an answer). Only the newest few per employee are kept. */
export interface ChatHistoryMessage {
  id: number;
  sender: "user" | "assistant";
  message: string;
  sources: ChatSource[];
  created_at: string;
}

export interface RegisterRequest {
  emp_id: string;
  role: Role;
}

export interface ResetPasswordRequest {
  emp_id: string;
}

export interface CreateEmployeeRequest {
  emp_id: string;
  full_name: string;
  email: string;
  dept?: string | null;
  phone?: string | null;
  gender?: string | null;
  date_of_birth?: string | null;   // "YYYY-MM-DD"
  date_of_joining?: string | null; // "YYYY-MM-DD"
  salary?: number | null;
  is_confidential?: boolean;
}

export interface EmployeeSummary {
  emp_id: string;
  full_name: string;
  email: string;
  dept: string | null;
}

export interface CredentialsResponse {
  emp_id: string;
  full_name: string;
  role: Role;
  temporary_password: string;
}

export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LeaveBalance {
  type_code: string;
  type_name: string;
  limit_type: "per_year" | "per_request";
  days_allowed: number;
  used_days: number;
  pending_days: number;
  remaining_days: number | null; // null for per_request types such as maternity
  max_days_per_request: number | null;
  can_apply_by_chat: boolean;
  require_document_above_days: number | null;
}

export interface LeaveRequestRow {
  id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  day_type: "full" | "half";
  days: number;
  status: LeaveStatus;
  reason: string | null;
  document_path: string | null;
  description: string;
  decided_by_name: string | null; // who approved or rejected it, once decided
  decision_note: string | null;   // the approver's comment (the reason, for a rejection)
}

export interface LeaveApplyRequest {
  leave_type: string;
  start_date: string;
  end_date?: string;
  day_type: "full" | "half";
  reason?: string;
  document_path?: string;
}

// ---- work from home: not leave, so its own request rows (GET /wfh/mine) and no balance
export interface WfhRequestRow {
  id: number;
  start_date: string;
  end_date: string;
  day_type: "full" | "half";
  days: number;
  status: LeaveStatus;
  reason: string | null;
  description: string;
  decided_by_name: string | null; // who approved or rejected it, once decided
  decision_note: string | null;   // the super admin's comment (the reason, for a rejection)
}

export interface WfhApplyRequest {
  start_date: string;
  end_date?: string;
  day_type: "full" | "half";
  reason?: string;
}

/** A work from home request waiting for the super admin (GET /wfh/approvals). */
export interface WfhApproval {
  id: number;
  emp_id: string;
  full_name: string;
  description: string;
  reason: string | null;
  requested_at: string;
}

export interface Approval {
  id: number;
  emp_id: string;
  full_name: string;
  leave_type: string;
  description: string;
  reason: string | null;
  has_document: boolean;
  requested_at: string;
}

// ---- attendance. Times are UTC text; show them with formatClock (India time).
export type AttendanceAccess = "superadmin" | "hr" | "pm" | "employee" | "none";

export interface AttendanceToday {
  work_date: string;
  day_note: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  status: string;
  is_late: boolean;
  is_early_leave: boolean;
  check_in_reason: string | null; // why the person was late, when they said
  check_out_reason: string | null; // why the person left before the end of office hours, when they said
  worked_minutes: number | null;
  can_check_in: boolean;
  can_check_out: boolean;
  office_start: string;
  office_end: string;
  late_after: string;
  network_check_enabled: boolean;
}

export interface AttendanceDay {
  date: string;
  weekday: string;
  status: string;
  check_in_at: string | null;
  check_out_at: string | null;
  worked_minutes: number | null;
  is_late: boolean;
  is_early_leave: boolean;
  check_in_reason: string | null;
  check_out_reason: string | null;
  note: string | null;
}

export interface AttendanceSummary {
  present: number;
  half_day: number;
  absent: number;
  incomplete: number;
  on_leave: number;
  wfh: number;
  holiday: number;
  weekend: number;
  checked_in: number;
  not_checked_in: number;
  late_days: number;
  early_leave_days: number;
  worked_minutes: number;
}

export interface AttendanceMonth {
  emp_id: string;
  full_name: string;
  month: string;
  days: AttendanceDay[];
  summary: AttendanceSummary;
}

export interface AttendancePersonDay extends AttendanceDay {
  emp_id: string;
  full_name: string;
  dept: string | null;
}

export interface AttendanceTeam {
  date: string;
  people: AttendancePersonDay[];
  summary: AttendanceSummary;
}

export interface AttendanceCorrection {
  id: number;
  employee_id: number;
  emp_id: string | null;
  full_name: string | null;
  dept: string | null;
  work_date: string;
  requested_check_in: string | null;
  requested_check_out: string | null;
  current_check_in_at: string | null;
  current_check_out_at: string | null;
  reason: string;
  status: string;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}

export interface AttendanceCorrectionRequest {
  work_date: string;
  check_in_time?: string;
  check_out_time?: string;
  reason: string;
}

// ---- super admin
export interface SuperadminEmployee {
  emp_id: string;
  full_name: string;
  dept: string | null;
  role: Role;
  has_attendance: boolean;
}

export interface SuperadminLeaveType {
  code: string;
  name: string;
}

export interface SuperadminLeaveRequest {
  emp_id: string;
  leave_type: string;
  start_date: string;
  end_date?: string;
  day_type: "full" | "half";
  reason?: string;
}

export interface SuperadminAttendanceRequest {
  emp_id: string;
  work_date: string;
  check_in_time?: string;
  check_out_time?: string;
}

export interface SuperadminResult {
  message: string;
}

/** One row of the super admin's audit trail (GET /superadmin/audit-log). */
export interface SuperadminAuditEntry {
  id: number;
  actor_emp_id: string;
  target_emp_id: string | null; // empty for a change to the whole company, such as a holiday
  action:
    | "leave_applied"
    | "attendance_set"
    | "government_id_viewed"
    | "government_id_cleared"
    | "holiday_added"
    | "holiday_edited"
    | "holiday_removed"
    | "wfh_applied";
  details: Record<string, unknown>;
  created_at: string;
}

/** One line of the employee report: one person over the chosen period (GET /superadmin/employee-report). */
export interface EmployeeReportRow {
  emp_id: string;
  full_name: string;
  dept: string | null;
  present_days: number;
  half_days: number;
  absent_days: number;
  no_check_out_days: number;
  wfh_days: number;
  leave_days: Record<string, number>; // days taken, by leave type code
  leave_days_total: number;
  late_check_ins: number; // checked in after the late time
  early_leaves: number; // checked out before the end of office hours
  worked_minutes: number;
}

export interface EmployeeReport {
  start_date: string;
  end_date: string;
  working_days: number;
  late_after: string; // "10:15", the 24 hour clock
  office_end: string; // "19:00"
  leave_types: { code: string; name: string }[];
  employees: EmployeeReportRow[];
}

/** One WhatsApp number that receives the twice-daily HR report (GET/POST /superadmin/whatsapp-numbers). */
export interface WhatsAppReportNumber {
  id: number;
  label: string;
  phone_number: string;
  created_at: string;
  /** Switched on = gets the report. A server that has not run sql/23 yet leaves this out, which means on. */
  is_active?: boolean;
}

/** The outcome of sending the report to one number (POST /superadmin/whatsapp-report/send-now). */
export interface WhatsAppReportSendResult {
  label: string;
  phone_number: string;
  ok: boolean;
  error: string | null;
}

// ---- attendance admin (office network), HR only
export interface OfficeNetwork {
  id: number;
  label: string;
  cidr: string;
  is_active: boolean;
}

export interface AttendanceAdminSettings {
  network_check_enabled: boolean;
  office_networks: OfficeNetwork[];
}

export interface AddOfficeNetworkRequest {
  label: string;
  cidr: string;
}

export interface NetworkCheckRequest {
  enabled: boolean;
}

// ---- shared documents (Google-Drive-like: everyone sees every name, access is by request)
export interface DocumentOwner {
  emp_id: string;
  full_name: string;
}

export type DocumentAccessState =
  | { state: "owner" }
  | { state: "none" }
  | { state: "pending"; requested_at: string }
  | { state: "approved"; expires_at: string }
  | { state: "denied" };

export interface SharedDocumentRow {
  id: number;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
  owner: DocumentOwner | null;
  is_owner: boolean;
  my_access: DocumentAccessState;
}

export interface SharedDocumentAccessRequest {
  id: number;
  requester: DocumentOwner | null;
  status: "pending" | "approved" | "denied";
  requested_at: string;
  decided_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

export interface SharedDocumentDetail {
  id: number;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
  owner: DocumentOwner | null;
  is_owner: boolean;
  requests?: SharedDocumentAccessRequest[];
  my_access?: DocumentAccessState;
}

export interface PendingDocumentRequest {
  id: number;
  document: { id: number; original_filename: string };
  requester: DocumentOwner | null;
  requested_at: string;
}

export interface MyDocumentRequest {
  id: number;
  document: { id: number; original_filename: string };
  status: "pending" | "approved" | "denied";
  requested_at: string;
  decided_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

export interface DocumentAccessDecisionRequest {
  decision: "approved" | "denied";
}

// ---- my payslips (self-serve, generated on first request)
export interface PayslipMonth {
  month: string;    // "2026-11"
  label: string;    // "November 2026"
  available: boolean;
  disabled_reason: "future" | "before_joining" | null;
}

export interface SignedDownload {
  url: string;
  valid_for_seconds: number;
}

// ---- 1-to-1 messages (open: any employee, including HR/CEO/the super admin, may message any other)
export interface MessagePerson {
  emp_id: string | null;   // null only for someone who has since left (kept so old history still reads)
  full_name: string;
  dept: string | null;
  role: string | null;
  is_online: boolean;      // best-effort: active within the last couple of minutes (see app/core/presence.py)
}

export interface Conversation {
  person: MessagePerson;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

export interface DirectMessage {
  id: number;
  mine: boolean;
  body: string | null;
  attachment_path: string | null;
  attachment_filename: string | null;
  attachment_content_type: string | null;
  created_at: string;
}

export interface MessageThread {
  person: MessagePerson;
  messages: DirectMessage[];
}

export interface MessageAttachmentUpload {
  attachment_path: string;
  attachment_filename: string;
  attachment_content_type: string;
}


// ---------------------------------------------------------------- government ID (Aadhaar / PAN)
export type GovernmentIdType = "aadhaar" | "pan";

/** GET /government-id. The number is always masked ("Aadhaar ending 1234"). */
export interface GovernmentIdStatus {
  submitted: boolean;
  required: boolean;
  id_type: GovernmentIdType | null;
  masked_number: string | null;
  submitted_at: string | null;
}

export interface GovernmentIdSaved {
  submitted: boolean;
  id_type: GovernmentIdType;
  masked_number: string;
  message: string;
}

export interface GovernmentIdImageUploaded {
  side: "front" | "back";
  image_path: string;
  content_type: string;
}

export interface SubmitGovernmentIdRequest {
  id_type: GovernmentIdType;
  id_number: string;
  front_image_path: string;
  back_image_path?: string | null;
}

/** Super admin only: one person's ID with the full number. */
export interface SuperadminGovernmentId {
  emp_id: string;
  full_name: string;
  id_type: GovernmentIdType;
  id_number: string;
  masked_number: string;
  submitted_at: string;
  front_image_path: string;
  back_image_path: string | null;
}

/** Super admin only: one line of the overview of who has submitted. */
export interface SuperadminGovernmentIdRow {
  emp_id: string;
  full_name: string;
  dept: string | null;
  role: string | null;
  submitted: boolean;
  id_type: GovernmentIdType | null;
  masked_number: string | null;
  submitted_at: string | null;
}

// One row of the backend's holidays table: a date and what it is called.
export interface Holiday {
  holiday_date: string; // "2026-12-25"
  name: string;
}

/** What the backend answers after the super admin adds or edits a holiday: a sentence to show, and the holiday as it is now. */
export interface HolidayChangeResult {
  message: string;
  holiday: Holiday;
}
