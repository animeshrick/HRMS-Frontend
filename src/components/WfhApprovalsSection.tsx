import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { decideWfh, getWfhApprovals } from "../api/wfh";
import { useAuth } from "../app/AuthContext";
import { describeError } from "../lib/errors";
import { ErrorMessage } from "./ErrorMessage";
import { useToast } from "./Toast";

// The work from home requests waiting for the super admin, shown under the leave requests on the Approvals page.
// Work from home is not leave (its own requests and endpoints), so it has its own list and its own decision call.
// Only the super admin decides, so everybody else is never asked for the list and sees nothing here.
export function WfhApprovalsSection() {
  const { session } = useAuth();
  const token = session!.accessToken;
  const employeeId = session!.employeeId;
  const queryClient = useQueryClient();
  const toast = useToast();
  const isSuperadmin = session!.role === "superadmin";
  const [rejectingId, setRejectingId] = useState<number | null>(null); // the request whose reason is being written
  const [rejectReason, setRejectReason] = useState("");

  // The same query as the notifier in the layout, the Approvals page and the Home page.
  const query = useQuery({ queryKey: ["wfh-approvals", employeeId], queryFn: () => getWfhApprovals(token), enabled: isSuperadmin });

  const decisionMutation = useMutation({
    mutationFn: (input: { wfhId: number; decision: "approved" | "rejected"; note?: string }) =>
      decideWfh(token, input.wfhId, input.decision, input.note),
    onSuccess: (_result, input) => {
      toast.success(input.decision === "approved" ? "Work from home approved" : "Work from home rejected");
      setRejectingId(null);
      setRejectReason("");
    },
    // Refresh even after an error: someone else may have decided the request first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["wfh-approvals", employeeId] }),
  });

  const approvals = isSuperadmin && Array.isArray(query.data) ? query.data : [];
  if (!isSuperadmin || (approvals.length === 0 && !query.isError && !decisionMutation.isError)) {
    return null;
  }

  return (
    <section aria-label="Work from home requests" className="space-y-3">
      <h2 className="section-title">Work from home requests</h2>
      {query.isError && <ErrorMessage message={describeError(query.error)} />}
      {decisionMutation.isError && <ErrorMessage message={describeError(decisionMutation.error)} />}
      <ul className="space-y-3">
        {approvals.map((approval) => (
          <li key={approval.id} className="card">
            <p className="font-medium">
              {approval.full_name} ({approval.emp_id})
            </p>
            <p className="text-sm text-ink-2">{approval.description}</p>
            {approval.reason && <p className="text-sm text-ink-3">Reason: {approval.reason}</p>}
            {rejectingId === approval.id && (
              <div className="mt-3 space-y-2">
                <label htmlFor={`wfh-reject-reason-${approval.id}`} className="block text-sm font-medium text-ink-2">
                  Why are you rejecting this work from home request? The employee will see this.
                </label>
                <textarea
                  id={`wfh-reject-reason-${approval.id}`}
                  value={rejectReason}
                  onChange={(event) => setRejectReason(event.target.value)}
                  maxLength={500}
                  rows={3}
                  className="field w-full"
                />
                <div className="flex gap-2 text-sm">
                  <button
                    type="button"
                    disabled={decisionMutation.isPending || rejectReason.trim() === ""}
                    onClick={() => decisionMutation.mutate({ wfhId: approval.id, decision: "rejected", note: rejectReason.trim() })}
                    className="btn btn-sm btn-bad"
                  >
                    {decisionMutation.isPending ? "Rejecting..." : "Confirm rejection"}
                  </button>
                  <button type="button" onClick={() => setRejectingId(null)} className="btn btn-sm btn-quiet">
                    Cancel
                  </button>
                </div>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <button
                type="button"
                disabled={decisionMutation.isPending}
                onClick={() => decisionMutation.mutate({ wfhId: approval.id, decision: "approved" })}
                className="btn btn-sm btn-ok"
              >
                {decisionMutation.isPending && decisionMutation.variables?.wfhId === approval.id && decisionMutation.variables?.decision === "approved"
                  ? "Approving..."
                  : "Approve"}
              </button>
              <button
                type="button"
                disabled={decisionMutation.isPending}
                onClick={() => {
                  setRejectingId(approval.id);
                  setRejectReason("");
                }}
                className="btn btn-sm btn-bad"
              >
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
