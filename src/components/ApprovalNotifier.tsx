// Shows a browser notification when a new request is waiting for the super admin: a leave or work from home request,
// an attendance correction, and a document access request (the super admin has no bell, which carries these for everyone else).
// Only the super admin decides leave, work from home and attendance corrections (the server sends an empty list to HR, PM and the CEO),
// so nobody else is watched. It renders nothing. It uses the same query keys as the Approvals, Team attendance and Home
// pages, so the requests are shared with them and are not fetched twice.
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { getCorrectionInbox } from "../api/attendance";
import { getRequestsInbox } from "../api/documents";
import { getApprovals } from "../api/leave";
import { getWfhApprovals } from "../api/wfh";
import { useAuth } from "../app/AuthContext";
import { showBrowserNotification } from "../lib/browserNotifications";
import { formatDayLabel } from "../lib/time";
import { useAnnounceNew } from "../lib/useAnnounceNew";

const REFRESH_MILLISECONDS = 60_000; // a request is not urgent to the second; once a minute is plenty

export function ApprovalNotifier() {
  const { session } = useAuth();
  const navigate = useNavigate();

  const isSuperadmin = session?.role === "superadmin" && !session.mustChangePassword && !session.mustSubmitGovernmentId;
  const employeeId = session?.employeeId;

  const approvalsQuery = useQuery({
    queryKey: ["approvals", employeeId],
    queryFn: () => getApprovals(session!.accessToken),
    enabled: isSuperadmin,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });
  const wfhApprovalsQuery = useQuery({
    queryKey: ["wfh-approvals", employeeId],
    queryFn: () => getWfhApprovals(session!.accessToken),
    enabled: isSuperadmin,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });
  const correctionsQuery = useQuery({
    queryKey: ["attendance-inbox", employeeId],
    queryFn: () => getCorrectionInbox(session!.accessToken),
    enabled: isSuperadmin,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });
  const documentsQuery = useQuery({
    queryKey: ["documents-inbox", employeeId],
    queryFn: () => getRequestsInbox(session!.accessToken),
    enabled: isSuperadmin,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });

  // A switched-off query still shows whatever another part of the app put in the same cache entry (the bell
  // reads the document requests of everyone but the super admin), so the lists count only while the queries are on.
  // Anything other than a list (an error body, a proxy page) is treated as empty.
  const approvals = isSuperadmin && Array.isArray(approvalsQuery.data) ? approvalsQuery.data : [];
  const wfhApprovals = isSuperadmin && Array.isArray(wfhApprovalsQuery.data) ? wfhApprovalsQuery.data : [];
  const corrections = isSuperadmin && Array.isArray(correctionsQuery.data) ? correctionsQuery.data : [];
  const documentRequests = isSuperadmin && Array.isArray(documentsQuery.data) ? documentsQuery.data : [];

  useAnnounceNew(
    approvals,
    isSuperadmin && approvalsQuery.isSuccess,
    (approval) => `approval-${approval.id}`,
    (approval) =>
      showBrowserNotification({
        title: `New request from ${approval.full_name}`,
        body: approval.reason ? `${approval.description}\n${approval.reason}` : approval.description,
        tag: `approval-${approval.id}`,
        onClick: () => navigate("/approvals"),
      }),
  );
  useAnnounceNew(
    wfhApprovals,
    isSuperadmin && wfhApprovalsQuery.isSuccess,
    (approval) => `wfh-approval-${approval.id}`,
    (approval) =>
      showBrowserNotification({
        title: `New work from home request from ${approval.full_name}`,
        body: approval.reason ? `${approval.description}\n${approval.reason}` : approval.description,
        tag: `wfh-approval-${approval.id}`,
        onClick: () => navigate("/approvals"),
      }),
  );
  useAnnounceNew(
    corrections,
    isSuperadmin && correctionsQuery.isSuccess,
    (correction) => `correction-inbox-${correction.id}`,
    (correction) =>
      showBrowserNotification({
        title: `Attendance correction from ${correction.full_name ?? "a colleague"}`,
        body: `${formatDayLabel(correction.work_date)}: ${correction.reason}`,
        tag: `correction-inbox-${correction.id}`,
        onClick: () => navigate("/attendance/team"),
      }),
  );
  useAnnounceNew(
    documentRequests,
    isSuperadmin && documentsQuery.isSuccess,
    (request) => `document-request-${request.id}`,
    (request) =>
      showBrowserNotification({
        title: "Someone asked for a document",
        body: `${request.requester?.full_name ?? "A colleague"} asked for access to ${request.document.original_filename}`,
        tag: `document-request-${request.id}`,
        onClick: () => navigate("/documents"),
      }),
  );

  return null;
}
