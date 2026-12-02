import { apiRequest } from "./client";
import type {
  EmployeeReport,
  HolidayChangeResult,
  LeaveBalance,
  SuperadminAttendanceRequest,
  SuperadminAuditEntry,
  SuperadminEmployee,
  SuperadminLeaveRequest,
  SuperadminLeaveType,
  SuperadminResult,
  WhatsAppReportNumber,
  WhatsAppReportSendResult,
} from "./types";

// All of these are for the super admin only. The backend checks the role, hiding the page is just for convenience.
export const getSuperadminEmployees = (token: string) => apiRequest<SuperadminEmployee[]>("/superadmin/employees", { token });

export const getSuperadminLeaveTypes = (token: string) => apiRequest<SuperadminLeaveType[]>("/superadmin/leave-types", { token });

export const getBalancesFor = (token: string, empId: string, onDate: string) =>
  apiRequest<LeaveBalance[]>(`/superadmin/leave-balances/${encodeURIComponent(empId)}?on_date=${onDate}`, { token });

export const applyLeaveFor = (token: string, request: SuperadminLeaveRequest) =>
  apiRequest<SuperadminResult>("/superadmin/leave", { method: "POST", body: request, token });

export const markAttendanceFor = (token: string, request: SuperadminAttendanceRequest) =>
  apiRequest<SuperadminResult>("/superadmin/attendance", { method: "POST", body: request, token });

// Who the super admin acted on, what was done, and when. Newest first.
export const getSuperadminAuditLog = (token: string) => apiRequest<SuperadminAuditEntry[]>("/superadmin/audit-log", { token });

// Every employee's attendance, leave taken, late check-ins and early leaves for one period (dates as YYYY-MM-DD).
export const getEmployeeReport = (token: string, startDate: string, endDate: string) =>
  apiRequest<EmployeeReport>(`/superadmin/employee-report?start_date=${startDate}&end_date=${endDate}`, { token });

// ---- company holidays. Everyone reads the list with getHolidays (api/holidays.ts); only the super admin changes it.
export const addHoliday = (token: string, holidayDate: string, name: string) =>
  apiRequest<HolidayChangeResult>("/superadmin/holidays", { method: "POST", body: { holiday_date: holidayDate, name }, token });

// The date in the address is the holiday as it is now; the date in the body is where it should be after the change (the same date to only rename it).
export const updateHoliday = (token: string, currentDate: string, newDate: string, name: string) =>
  apiRequest<HolidayChangeResult>(`/superadmin/holidays/${currentDate}`, { method: "POST", body: { holiday_date: newDate, name }, token });

export const removeHoliday = (token: string, holidayDate: string) =>
  apiRequest<SuperadminResult>(`/superadmin/holidays/${holidayDate}`, { method: "DELETE", token });

// ---- the twice-daily WhatsApp report (attendance, leave, WFH), sent through AiSensy at 11am and 5pm
export const getWhatsappNumbers = (token: string) => apiRequest<WhatsAppReportNumber[]>("/superadmin/whatsapp-numbers", { token });

export const addWhatsappNumber = (token: string, label: string, phoneNumber: string) =>
  apiRequest<WhatsAppReportNumber>("/superadmin/whatsapp-numbers", { method: "POST", body: { label, phone_number: phoneNumber }, token });

export const updateWhatsappNumber = (token: string, numberId: number, label: string, phoneNumber: string) =>
  apiRequest<WhatsAppReportNumber>(`/superadmin/whatsapp-numbers/${numberId}`, { method: "POST", body: { label, phone_number: phoneNumber }, token });

export const setWhatsappNumberActive = (token: string, numberId: number, isActive: boolean) =>
  apiRequest<WhatsAppReportNumber>(`/superadmin/whatsapp-numbers/${numberId}/active`, { method: "POST", body: { is_active: isActive }, token });

export const removeWhatsappNumber = (token: string, numberId: number) =>
  apiRequest<{ message: string }>(`/superadmin/whatsapp-numbers/${numberId}`, { method: "DELETE", token });

export const sendWhatsappReportNow = (token: string) =>
  apiRequest<WhatsAppReportSendResult[]>("/superadmin/whatsapp-report/send-now", { method: "POST", token });

