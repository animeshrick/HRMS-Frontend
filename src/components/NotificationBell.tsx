import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { getMyCorrections } from "../api/attendance";
import { getMyLeaves } from "../api/leave";
import { getMyWfh } from "../api/wfh";
import { getMyRequests, getRequestsInbox } from "../api/documents";
import { useAuth } from "../app/AuthContext";
import { showBrowserNotification } from "../lib/browserNotifications";
import { describeError } from "../lib/errors";
import {
  correctionSummary,
  decisionSummary,
  documentDecisionSummary,
  isCorrectionDecided,
  isDecided,
  isDocumentRequestDecided,
  readSeenIds,
  writeSeenIds,
} from "../lib/decisions";
import { formatDayLabel } from "../lib/time";
import { useAnnounceNew } from "../lib/useAnnounceNew";
import { BrowserNotificationControl } from "./BrowserNotificationControl";

const REFRESH_MILLISECONDS = 60_000; // a decision is not urgent; once a minute is plenty

export function NotificationBell() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [seenIds, setSeenIds] = useState<number[]>([]);
  const [seenWfhIds, setSeenWfhIds] = useState<number[]>([]);
  const [seenCorrectionIds, setSeenCorrectionIds] = useState<number[]>([]);
  const [seenDocumentRequestIds, setSeenDocumentRequestIds] = useState<number[]>([]);
  const [seenDocumentDecisionIds, setSeenDocumentDecisionIds] = useState<number[]>([]);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const employeeId = session?.employeeId;

  useEffect(() => {
    if (employeeId !== undefined) {
      setSeenIds(readSeenIds(employeeId));
      setSeenWfhIds(readSeenIds(employeeId, "wfh"));
      setSeenCorrectionIds(readSeenIds(employeeId, "correction"));
      setSeenDocumentRequestIds(readSeenIds(employeeId, "document-request"));
      setSeenDocumentDecisionIds(readSeenIds(employeeId, "document-decision"));
    }
  }, [employeeId]);

  const leavesQuery = useQuery({
    queryKey: ["my-leaves", employeeId],
    queryFn: () => getMyLeaves(session!.accessToken),
    enabled: Boolean(session) && !session!.mustChangePassword && !session!.mustSubmitGovernmentId,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });

  // Work from home is not leave: its decisions come from their own list.
  const wfhQuery = useQuery({
    queryKey: ["my-wfh", employeeId],
    queryFn: () => getMyWfh(session!.accessToken),
    enabled: Boolean(session) && !session!.mustChangePassword && !session!.mustSubmitGovernmentId && session!.role !== "superadmin",
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });

  // The attendance corrections (CEO and CTO have no attendance, so nothing is asked for them).
  const correctionsQuery = useQuery({
    queryKey: ["attendance-corrections", employeeId],
    queryFn: () => getMyCorrections(session!.accessToken),
    enabled: Boolean(session) && !session!.mustChangePassword && !session!.mustSubmitGovernmentId && session!.attendanceAccess !== "none",
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });

  // Documents someone has asked ME for (I am the owner), and the outcome of requests I made myself.
  const documentsInboxQuery = useQuery({
    queryKey: ["documents-inbox", employeeId],
    queryFn: () => getRequestsInbox(session!.accessToken),
    enabled: Boolean(session) && !session!.mustChangePassword && !session!.mustSubmitGovernmentId,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });
  const myDocumentRequestsQuery = useQuery({
    queryKey: ["my-document-requests", employeeId],
    queryFn: () => getMyRequests(session!.accessToken),
    enabled: Boolean(session) && !session!.mustChangePassword && !session!.mustSubmitGovernmentId,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });

  // Anything other than a list (an error body, a proxy page) must not break the header.
  const decided = useMemo(() => {
    const rows = Array.isArray(leavesQuery.data) ? leavesQuery.data : [];
    return rows.filter(isDecided);
  }, [leavesQuery.data]);
  const unseen = useMemo(() => decided.filter((leave) => !seenIds.includes(leave.id)), [decided, seenIds]);
  const decidedWfh = useMemo(() => {
    const rows = Array.isArray(wfhQuery.data) ? wfhQuery.data : [];
    return rows.filter(isDecided);
  }, [wfhQuery.data]);
  const unseenWfh = useMemo(() => decidedWfh.filter((request) => !seenWfhIds.includes(request.id)), [decidedWfh, seenWfhIds]);
  // HR's own corrections are approved at once by "Auto": they are not news, so they never light the dot.
  const decidedCorrections = useMemo(() => {
    const rows = Array.isArray(correctionsQuery.data) ? correctionsQuery.data : [];
    return rows.filter(isCorrectionDecided);
  }, [correctionsQuery.data]);
  const unseenCorrections = useMemo(
    () => decidedCorrections.filter((correction) => correction.decision_note !== "Auto" && !seenCorrectionIds.includes(correction.id)),
    [decidedCorrections, seenCorrectionIds],
  );
  const pendingDocumentRequests = useMemo(
    () => (Array.isArray(documentsInboxQuery.data) ? documentsInboxQuery.data : []),
    [documentsInboxQuery.data],
  );
  const unseenDocumentRequests = useMemo(
    () => pendingDocumentRequests.filter((request) => !seenDocumentRequestIds.includes(request.id)),
    [pendingDocumentRequests, seenDocumentRequestIds],
  );
  const decidedDocumentRequests = useMemo(() => {
    const rows = Array.isArray(myDocumentRequestsQuery.data) ? myDocumentRequestsQuery.data : [];
    return rows.filter(isDocumentRequestDecided);
  }, [myDocumentRequestsQuery.data]);
  const unseenDocumentDecisions = useMemo(
    () => decidedDocumentRequests.filter((request) => !seenDocumentDecisionIds.includes(request.id)),
    [decidedDocumentRequests, seenDocumentDecisionIds],
  );
  const unseenCount = unseen.length + unseenWfh.length + unseenCorrections.length + unseenDocumentRequests.length + unseenDocumentDecisions.length;

  // Browser notifications: one pop-up for each item that shows up after the first load of the page.
  // (HR's own "Auto" corrections are not news, the same as for the red dot.)
  const announceableCorrections = useMemo(
    () => decidedCorrections.filter((correction) => correction.decision_note !== "Auto"),
    [decidedCorrections],
  );
  useAnnounceNew(
    decided,
    leavesQuery.isSuccess,
    (leave) => `leave-${leave.id}`,
    (leave) =>
      showBrowserNotification({
        title: `Your leave request was ${leave.status}`,
        body: leave.description ? `${leave.description}\n${decisionSummary(leave)}` : decisionSummary(leave),
        tag: `leave-${leave.id}`,
        onClick: () => navigate("/leave"),
      }),
  );
  useAnnounceNew(
    decidedWfh,
    wfhQuery.isSuccess,
    (request) => `wfh-${request.id}`,
    (request) =>
      showBrowserNotification({
        title: `Your work from home request was ${request.status}`,
        body: request.description ? `${request.description}\n${decisionSummary(request)}` : decisionSummary(request),
        tag: `wfh-${request.id}`,
        onClick: () => navigate("/wfh"),
      }),
  );
  useAnnounceNew(
    announceableCorrections,
    correctionsQuery.isSuccess,
    (correction) => `correction-${correction.id}`,
    (correction) =>
      showBrowserNotification({
        title: `Your attendance correction was ${correction.status}`,
        body: `${formatDayLabel(correction.work_date)}: ${correctionSummary(correction)}`,
        tag: `correction-${correction.id}`,
        onClick: () => navigate("/attendance"),
      }),
  );
  useAnnounceNew(
    pendingDocumentRequests,
    documentsInboxQuery.isSuccess,
    (request) => `document-request-${request.id}`,
    (request) =>
      showBrowserNotification({
        title: "Someone asked for a document",
        body: `${request.requester?.full_name ?? "A colleague"} asked for access to ${request.document.original_filename}`,
        tag: `document-request-${request.id}`,
        onClick: () => navigate("/documents"),
      }),
  );
  useAnnounceNew(
    decidedDocumentRequests,
    myDocumentRequestsQuery.isSuccess,
    (request) => `document-decision-${request.id}`,
    (request) =>
      showBrowserNotification({
        title: `Your document request was ${request.status}`,
        body: `${request.document.original_filename}: ${documentDecisionSummary(request)}`,
        tag: `document-decision-${request.id}`,
        onClick: () => navigate("/documents"),
      }),
  );

  // Close when clicking anywhere else, or on Escape.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  if (!session || session.mustChangePassword) {
    return null;
  }

  function openPanel() {
    setIsOpen((wasOpen) => {
      const willOpen = !wasOpen;
      if (willOpen && employeeId !== undefined) {
        const allIds = decided.map((leave) => leave.id);
        setSeenIds(allIds);
        writeSeenIds(employeeId, allIds); // opening the panel is what marks them read
        const allWfhIds = decidedWfh.map((request) => request.id);
        setSeenWfhIds(allWfhIds);
        writeSeenIds(employeeId, allWfhIds, "wfh");
        const allCorrectionIds = decidedCorrections.map((correction) => correction.id);
        setSeenCorrectionIds(allCorrectionIds);
        writeSeenIds(employeeId, allCorrectionIds, "correction");
        const allDocumentRequestIds = pendingDocumentRequests.map((request) => request.id);
        setSeenDocumentRequestIds(allDocumentRequestIds);
        writeSeenIds(employeeId, allDocumentRequestIds, "document-request");
        const allDocumentDecisionIds = decidedDocumentRequests.map((request) => request.id);
        setSeenDocumentDecisionIds(allDocumentDecisionIds);
        writeSeenIds(employeeId, allDocumentDecisionIds, "document-decision");
      }
      return willOpen;
    });
  }

  const badgeLabel = unseenCount > 0 ? `${unseenCount} new decision${unseenCount === 1 ? "" : "s"}` : "No new notifications";

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={openPanel}
        aria-label={badgeLabel}
        aria-expanded={isOpen}
        className="relative rounded-lg p-2 text-ink-2 transition hover:bg-surface-2 hover:text-ink"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.3 21a2 2 0 0 0 3.4 0" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {unseenCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-bad ring-2 ring-surface"
          />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-2 shadow-pop">
          <BrowserNotificationControl />
          {(leavesQuery.isError || wfhQuery.isError || correctionsQuery.isError || documentsInboxQuery.isError || myDocumentRequestsQuery.isError) && (
            <p role="alert" className="px-2 py-2 text-sm text-bad">
              Could not load your notifications.{" "}
              {describeError(leavesQuery.error ?? wfhQuery.error ?? correctionsQuery.error ?? documentsInboxQuery.error ?? myDocumentRequestsQuery.error)}
            </p>
          )}
          {pendingDocumentRequests.length > 0 && (
            <>
              <p className="px-2 py-1 text-xs font-medium text-ink-3">Document requests waiting for you</p>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {pendingDocumentRequests.slice(0, 10).map((request) => (
                  <li key={`doc-request-${request.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        navigate("/documents");
                      }}
                      className="flex w-full items-start gap-2 px-2 py-2 text-left hover:bg-canvas"
                    >
                      <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">{request.document.original_filename}</span>
                        <span className="block text-xs text-ink-3">
                          {request.requester?.full_name} ({request.requester?.emp_id}) asked for access
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {decidedDocumentRequests.length > 0 && (
            <>
              <p className="px-2 py-1 text-xs font-medium text-ink-3">Document access decisions</p>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {decidedDocumentRequests.slice(0, 10).map((request) => (
                  <li key={`doc-decision-${request.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        navigate("/documents");
                      }}
                      className="flex w-full items-start gap-2 px-2 py-2 text-left hover:bg-canvas"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${request.status === "approved" ? "bg-ok" : "bg-bad"}`}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">{request.document.original_filename}</span>
                        <span className={`block text-xs ${request.status === "approved" ? "text-ok" : "text-bad"}`}>
                          {documentDecisionSummary(request)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {decided.length > 0 && <p className="px-2 py-1 text-xs font-medium text-ink-3">Leave decisions</p>}
          {decided.length === 0 &&
            decidedWfh.length === 0 &&
            decidedCorrections.length === 0 &&
            pendingDocumentRequests.length === 0 &&
            decidedDocumentRequests.length === 0 && <p className="px-2 py-3 text-sm text-ink-3">Nothing decided yet.</p>}
          {decided.length > 0 && (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {decided.slice(0, 10).map((leave) => (
                <li key={leave.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      navigate("/leave");
                    }}
                    className="flex w-full items-start gap-2 px-2 py-2 text-left hover:bg-canvas"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${leave.status === "approved" ? "bg-ok" : "bg-bad"}`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-ink">{leave.description}</span>
                      <span className={`block text-xs ${leave.status === "approved" ? "text-ok" : "text-bad"}`}>
                        {decisionSummary(leave)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {decidedWfh.length > 0 && (
            <>
              <p className="px-2 py-1 text-xs font-medium text-ink-3">Work from home decisions</p>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {decidedWfh.slice(0, 10).map((request) => (
                  <li key={`wfh-${request.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        navigate("/wfh");
                      }}
                      className="flex w-full items-start gap-2 px-2 py-2 text-left hover:bg-canvas"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${request.status === "approved" ? "bg-ok" : "bg-bad"}`}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">{request.description}</span>
                        <span className={`block text-xs ${request.status === "approved" ? "text-ok" : "text-bad"}`}>
                          {decisionSummary(request)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {decidedCorrections.length > 0 && (
            <>
              <p className="px-2 py-1 text-xs font-medium text-ink-3">Attendance corrections</p>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {decidedCorrections.slice(0, 10).map((correction) => (
                  <li key={`correction-${correction.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        navigate("/attendance");
                      }}
                      className="flex w-full items-start gap-2 px-2 py-2 text-left hover:bg-canvas"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${correction.status === "approved" ? "bg-ok" : "bg-bad"}`}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">Correction for {formatDayLabel(correction.work_date)}</span>
                        <span className={`block text-xs ${correction.status === "approved" ? "text-ok" : "text-bad"}`}>
                          {correctionSummary(correction)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
