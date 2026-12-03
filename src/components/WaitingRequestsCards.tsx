import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { getCorrectionInbox } from "../api/attendance";
import { getApprovals } from "../api/leave";
import { getWfhApprovals } from "../api/wfh";
import { useAuth } from "../app/AuthContext";
import { ErrorMessage } from "./ErrorMessage";
import { Badge, Card, CardTitle } from "./ui";
import { describeError } from "../lib/errors";
import { formatClock, formatDayLabel, formatShortTime } from "../lib/time";

// How many requests a section shows. The rest are one click away on the full page.
const CARDS_SHOWN = 4;

const CARD_LINK_CLASS = "block rounded-xl border border-line bg-surface p-3 transition hover:border-ink-3";

/** One section of the super admin's Home page: a title with the number waiting, up to four request cards, and a link to the full page. */
function WaitingSection({
  label,
  count,
  isPending,
  error,
  fullPagePath,
  children,
}: {
  label: string;
  count: number | undefined; // undefined while loading or after an error
  isPending: boolean;
  error: Error | null;
  fullPagePath: string;
  children: ReactNode; // the <li> cards
}) {
  return (
    <Card label={label}>
      <CardTitle aside={count ? <Badge tone="warn">{count} waiting</Badge> : undefined}>{label}</CardTitle>
      {isPending && <p className="text-sm text-ink-3">Loading...</p>}
      {error && <ErrorMessage message={describeError(error)} />}
      {count === 0 && <p className="text-sm text-ink-3">Nothing is waiting.</p>}
      {count !== undefined && count > 0 && <ul className="space-y-2">{children}</ul>}
      {count !== undefined && count > CARDS_SHOWN && (
        <Link to={fullPagePath} className="mt-3 inline-block text-sm text-ink-2 underline">
          View all {count}
        </Link>
      )}
    </Card>
  );
}

/** Leave requests waiting for a decision. Each card opens the Leave approvals page, where they are approved or rejected. */
export function LeaveRequestsCard() {
  const { session } = useAuth();
  // The same query as the notifier in the layout, so the list is shared and refreshed on its own.
  const query = useQuery({ queryKey: ["approvals", session!.employeeId], queryFn: () => getApprovals(session!.accessToken) });
  return (
    <WaitingSection label="Leave requests" count={query.data?.length} isPending={query.isPending} error={query.error} fullPagePath="/approvals">
      {(query.data ?? []).slice(0, CARDS_SHOWN).map((approval) => (
        <li key={approval.id}>
          <Link to="/approvals" className={CARD_LINK_CLASS}>
            <p className="font-medium text-ink">
              {approval.full_name} ({approval.emp_id})
            </p>
            <p className="text-sm text-ink-2">{approval.description}</p>
            {approval.reason && (
              <p className="truncate text-sm text-ink-3" title={approval.reason}>
                Reason: {approval.reason}
              </p>
            )}
            <p className="mt-1 text-xs text-ink-3">Requested {formatShortTime(approval.requested_at)}</p>
          </Link>
        </li>
      ))}
    </WaitingSection>
  );
}

/** Work from home requests waiting for a decision. Each card opens the Approvals page, where they are listed under the leave requests. */
export function WfhRequestsCard() {
  const { session } = useAuth();
  const query = useQuery({ queryKey: ["wfh-approvals", session!.employeeId], queryFn: () => getWfhApprovals(session!.accessToken) });
  return (
    <WaitingSection label="Work from home requests" count={query.data?.length} isPending={query.isPending} error={query.error} fullPagePath="/approvals">
      {(query.data ?? []).slice(0, CARDS_SHOWN).map((approval) => (
        <li key={approval.id}>
          <Link to="/approvals" className={CARD_LINK_CLASS}>
            <p className="font-medium text-ink">
              {approval.full_name} ({approval.emp_id})
            </p>
            <p className="text-sm text-ink-2">{approval.description}</p>
            {approval.reason && (
              <p className="truncate text-sm text-ink-3" title={approval.reason}>
                Reason: {approval.reason}
              </p>
            )}
            <p className="mt-1 text-xs text-ink-3">Requested {formatShortTime(approval.requested_at)}</p>
          </Link>
        </li>
      ))}
    </WaitingSection>
  );
}

/** Attendance correction requests waiting for a decision. Each card opens Team attendance, where they are listed at the top. */
export function CorrectionRequestsCard() {
  const { session } = useAuth();
  const query = useQuery({ queryKey: ["attendance-inbox", session!.employeeId], queryFn: () => getCorrectionInbox(session!.accessToken) });
  return (
    <WaitingSection label="Attendance corrections" count={query.data?.length} isPending={query.isPending} error={query.error} fullPagePath="/attendance/team">
      {(query.data ?? []).slice(0, CARDS_SHOWN).map((correction) => {
        // What the person asks to be saved: a check-in time, a check-out time, or both.
        const asks = [
          correction.requested_check_in ? `In ${formatClock(correction.requested_check_in)}` : "",
          correction.requested_check_out ? `Out ${formatClock(correction.requested_check_out)}` : "",
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <li key={correction.id}>
            <Link to="/attendance/team" className={CARD_LINK_CLASS}>
              <p className="font-medium text-ink">
                {correction.full_name} ({correction.emp_id})
              </p>
              <p className="text-sm text-ink-2">
                {formatDayLabel(correction.work_date)}
                {asks && `: ${asks}`}
              </p>
              <p className="truncate text-sm text-ink-3" title={correction.reason}>
                Reason: {correction.reason}
              </p>
              <p className="mt-1 text-xs text-ink-3">Requested {formatShortTime(correction.created_at)}</p>
            </Link>
          </li>
        );
      })}
    </WaitingSection>
  );
}
