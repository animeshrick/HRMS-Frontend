// Shows a browser notification to the super admin when someone gives a reason for checking in late or for leaving
// before the end of office hours. The reasons themselves are on the Team attendance page; this tells the super admin
// when a new one arrives. Only the super admin is watched. It renders nothing.
// It reads today's team list with the same query key as the Team attendance page, so the two share one request.
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { getTeamDay } from "../api/attendance";
import { useAuth } from "../app/AuthContext";
import { showBrowserNotification } from "../lib/browserNotifications";
import { useAnnounceNew } from "../lib/useAnnounceNew";

const REFRESH_MILLISECONDS = 60_000; // a reason is not urgent to the second; once a minute is plenty

type GivenReason = { key: string; fullName: string; kind: "late" | "early"; text: string };

export function AttendanceReasonNotifier() {
  const { session } = useAuth();
  const navigate = useNavigate();

  const isSuperadmin = session?.role === "superadmin" && !session.mustChangePassword && !session.mustSubmitGovernmentId;
  const employeeId = session?.employeeId;

  const teamQuery = useQuery({
    queryKey: ["attendance-team", employeeId, null], // null = today, as on the Team attendance page
    queryFn: () => getTeamDay(session!.accessToken, null),
    enabled: isSuperadmin,
    refetchInterval: REFRESH_MILLISECONDS,
    refetchOnWindowFocus: true,
  });

  // A switched-off query can still show what the Team attendance page put in the same cache entry, so this counts
  // only while the query is on. The day is part of each key, so tomorrow's reasons are new even for the same person.
  const team = isSuperadmin ? teamQuery.data : undefined;
  const people = team && Array.isArray(team.people) ? team.people : [];
  const reasons: GivenReason[] = [];
  for (const person of people) {
    if (person.check_in_reason) {
      reasons.push({ key: `late-${person.emp_id}-${team?.date}`, fullName: person.full_name, kind: "late", text: person.check_in_reason });
    }
    if (person.check_out_reason) {
      reasons.push({ key: `early-${person.emp_id}-${team?.date}`, fullName: person.full_name, kind: "early", text: person.check_out_reason });
    }
  }

  useAnnounceNew(
    reasons,
    isSuperadmin && teamQuery.isSuccess,
    (reason) => reason.key,
    (reason) =>
      showBrowserNotification({
        title: reason.kind === "late" ? `${reason.fullName} checked in late` : `${reason.fullName} left early`,
        body: reason.text,
        tag: `attendance-reason-${reason.key}`,
        onClick: () => navigate("/attendance/team"),
      }),
  );

  return null;
}
