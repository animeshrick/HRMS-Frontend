import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMyGovernmentId } from "../api/governmentId";
import { loadMyProfile } from "../api/profile";
import { useAuth } from "../app/AuthContext";
import { ErrorMessage } from "../components/ErrorMessage";
import { Loading } from "../components/Loading";
import { describeError } from "../lib/errors";
import { initialsOf } from "../lib/initials";

const ROLE_NAMES: Record<string, string> = { employee: "Employee", hr: "HR", superadmin: "Super admin", ceo: "CEO", pm: "PM (project manager)" };

/** "2022-01-03" becomes "03 Jan 2022". Anything that is not a date is shown as it is. */
function formatDate(dateText: string | null): string {
  if (!dateText) {
    return "Not recorded";
  }
  const date = new Date(`${dateText}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return dateText;
  }
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

/** The employee's photo, or their initials when there is none or it cannot be loaded (no broken-image icon). */
function ProfilePhoto({ fullName, imageUrl }: { fullName: string; imageUrl: string | null | undefined }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (imageUrl && failedUrl !== imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={`Photo of ${fullName}`}
        onError={() => setFailedUrl(imageUrl)}
        className="h-24 w-24 shrink-0 rounded-full border border-line object-cover"
      />
    );
  }
  return (
    <span aria-hidden="true" className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-brand text-3xl font-semibold text-brand-ink">
      {initialsOf(fullName)}
    </span>
  );
}

/** The page at /me: the logged-in employee's own details. Nobody else's. */
export function ProfilePage() {
  const { session } = useAuth();
  const profileQuery = useQuery({
    queryKey: ["my-profile", session?.employeeId],
    queryFn: () => loadMyProfile(session!.accessToken),
    enabled: Boolean(session),
    retry: false, // show the error at once; the page can be reloaded
  });
  // The government ID is shown masked ("Aadhaar ending 1234"). The full number is never sent here.
  const governmentIdQuery = useQuery({
    queryKey: ["my-government-id", session?.employeeId],
    queryFn: () => getMyGovernmentId(session!.accessToken),
    enabled: Boolean(session),
    retry: false,
  });

  if (profileQuery.isPending) {
    return <Loading label="Loading your profile" />;
  }
  if (profileQuery.isError) {
    return (
      <div className="page page-narrow">
        <ErrorMessage message={describeError(profileQuery.error)} />
      </div>
    );
  }

  const profile = profileQuery.data;
  // The department, else the job title. "Not recorded" only when both are empty (a blank counts as empty).
  const departmentText = [profile.dept, profile.job_summary].map((text) => text?.trim()).find((text) => text) ?? "Not recorded";
  const details: [string, string][] = [
    ["Employee ID", profile.emp_id],
    ["Department", departmentText],
    ["Role", ROLE_NAMES[profile.role] ?? profile.role],
    ["Reports to", profile.manager_name ?? "No manager set"],
    ["Email", profile.email ?? "Not recorded"],
    ["Phone", profile.phone ?? "Not recorded"],
    ["Gender", profile.gender ?? "Not recorded"],
    ["Date of joining", formatDate(profile.date_of_joining)],
    ["Date of birth", formatDate(profile.date_of_birth)],
    ["Address", profile.address ?? "Not recorded"],
    ["Emergency contact", profile.emergency_contact ?? "Not recorded"],
    ["Status", profile.is_active ? "Active" : "Not active"],
  ];
  // Left out for the super admin account, which is never asked for an ID.
  if (governmentIdQuery.data?.required) {
    details.push(["Government ID", governmentIdQuery.data.masked_number ?? "Not submitted"]);
  }

  return (
    <div className="page page-narrow">
      <div className="flex items-center gap-4">
        <ProfilePhoto fullName={profile.full_name} imageUrl={profile.image} />
        <div className="min-w-0">
          <h1 className="page-title">{profile.full_name}</h1>
          <p className="text-sm text-ink-2">Your profile. To change any detail, please ask the super admin.</p>
        </div>
      </div>
      <dl className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface">
        {details.map(([label, value]) => (
          <div key={label} className="grid grid-cols-1 gap-0.5 px-4 py-2 text-sm sm:grid-cols-3 sm:gap-3">
            <dt className="font-medium text-ink-2">{label}</dt>
            <dd className="min-w-0 break-words text-ink sm:col-span-2">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
