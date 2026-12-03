// Shared helper for leave and work from home requests (the Leave page and the WFH page both list the
// employee's own requests and let them cancel one that is still pending).

// Mirrors check_cancellable in the backend (app/hr/leave/service.py and app/hr/wfh/service.py): only a still-pending leave
// can be self-cancelled. Once the super admin has decided it - approved or rejected, started or
// not - the employee can no longer undo it themselves. Showing a Cancel button the server would
// refuse only teaches people to ignore error messages.
export function canCancelLeave(leave: { status: string }): boolean {
  return leave.status === "pending";
}
