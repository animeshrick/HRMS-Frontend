// Work From Home: its own page, separate from Leave (see LeavePage.tsx), because WFH is not time
// away from work - the employee is still working, just not from the office. It has its own requests
// and endpoints (/wfh/..., see api/wfh.ts) and no balance: an approved day counts as a working day.
import { useState, type FormEvent } from "react";
import { useToast } from "../components/Toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applyWfh, cancelWfh, getMyWfh } from "../api/wfh";
import { useAuth } from "../app/AuthContext";
import { ErrorMessage } from "../components/ErrorMessage";
import { FormField } from "../components/FormField";
import { SkeletonRows } from "../components/Loading";
import { describeError } from "../lib/errors";
import { decisionSummary } from "../lib/decisions";
import { canCancelLeave } from "../lib/leave";

export function WfhPage() {
  const { session } = useAuth();
  const token = session!.accessToken;
  const employeeId = session!.employeeId;
  const queryClient = useQueryClient();
  const toast = useToast();

  const requestsQuery = useQuery({ queryKey: ["my-wfh", employeeId], queryFn: () => getMyWfh(token) });

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dayType, setDayType] = useState<"full" | "half">("full");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const myRequests = requestsQuery.data ?? [];

  function refreshWfhData() {
    void queryClient.invalidateQueries({ queryKey: ["my-wfh", employeeId] });
  }

  const applyMutation = useMutation({
    mutationFn: () =>
      applyWfh(token, {
        start_date: startDate,
        end_date: dayType === "half" ? startDate : endDate || startDate,
        day_type: dayType,
        reason: reason.trim() || undefined,
      }),
    onSuccess: (result) => {
      setSuccessMessage(result.message);
      setStartDate("");
      setEndDate("");
      setReason("");
      refreshWfhData();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (wfhId: number) => cancelWfh(token, wfhId),
    onSuccess: () => {
      toast.success("Request cancelled");
      refreshWfhData();
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSuccessMessage(null);
    if (!startDate) {
      setFormError("Choose the start date.");
      return;
    }
    if (endDate && endDate < startDate) {
      setFormError("The end date is before the start date.");
      return;
    }
    setFormError(null);
    applyMutation.mutate();
  }

  return (
    <div className="page">
      <h1 className="page-title">Work from home</h1>

      <section aria-label="About work from home" className="card">
        <p className="text-sm font-medium text-ink-2">Work From Home</p>
        <p className="mt-1 text-sm text-ink-2">
          It is not leave: the day counts as a working day and uses no leave balance. Every request is approved by the super admin only.
        </p>
      </section>

      <form onSubmit={handleSubmit} noValidate className="card space-y-3">
        <h2 className="section-title">Mark a day as working from home</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Start date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <FormField
            label="End date (optional)"
            type="date"
            value={dayType === "half" ? startDate : endDate}
            disabled={dayType === "half"}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
        <fieldset className="flex gap-4 text-sm">
          <legend className="sr-only">Day type</legend>
          <label className="flex items-center gap-1">
            <input type="radio" name="wfh-day-type" checked={dayType === "full"} onChange={() => setDayType("full")} /> Full day
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name="wfh-day-type" checked={dayType === "half"} onChange={() => setDayType("half")} /> Half day
          </label>
        </fieldset>
        <FormField label="Reason (optional)" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
        <ErrorMessage message={formError ?? (applyMutation.isError ? describeError(applyMutation.error) : null)} />
        {successMessage && (
          <p role="status" className="notice border-ok/30 bg-ok-soft text-ok">
            {successMessage}
          </p>
        )}
        <button type="submit" disabled={applyMutation.isPending} className="btn btn-primary">
          {applyMutation.isPending ? "Sending..." : "Submit"}
        </button>
      </form>

      <section aria-label="My WFH requests" className="card">
        <h2 className="section-title mb-2">My requests</h2>
        {requestsQuery.isError && <ErrorMessage message={describeError(requestsQuery.error)} />}
        {cancelMutation.isError && <ErrorMessage message={describeError(cancelMutation.error)} />}
        {requestsQuery.isPending && <SkeletonRows rows={3} />}
        {requestsQuery.data && myRequests.length === 0 && <p className="text-sm text-ink-3">No WFH requests yet.</p>}
        <ul className="divide-y divide-line">
          {myRequests.map((request) => (
            <li key={request.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block">
                  #{request.id} {request.description}
                </span>
                {decisionSummary(request) && <span className="block text-xs text-ink-3">{decisionSummary(request)}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs capitalize">{request.status}</span>
                {canCancelLeave(request) && (
                  <button
                    type="button"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate(request.id)}
                    className="text-xs text-bad underline disabled:opacity-60"
                  >
                    {cancelMutation.isPending && cancelMutation.variables === request.id ? "Cancelling..." : "Cancel"}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
