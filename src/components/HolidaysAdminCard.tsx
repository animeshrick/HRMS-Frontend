import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { addHoliday, removeHoliday, updateHoliday } from "../api/superadmin";
import type { Holiday } from "../api/types";
import { useAuth } from "../app/AuthContext";
import { ErrorMessage } from "./ErrorMessage";
import { useToast } from "./Toast";
import { Badge, BUTTON_PRIMARY, BUTTON_QUIET, Card, CardTitle, INPUT } from "./ui";
import { describeError } from "../lib/errors";
import { companyToday, formatDayLabel } from "../lib/time";
import { useHolidays } from "../lib/useHolidays";

const MAXIMUM_NAME_LENGTH = 100;

// What one row is doing besides showing the holiday: being edited, or waiting for "yes, remove".
type RowMode = { kind: "edit"; currentDate: string; newDate: string; name: string } | { kind: "remove"; holidayDate: string } | null;

/** "2026-12-25" -> "Fri, 25 Dec 2026". */
const formatHolidayDate = (dateText: string) => `${formatDayLabel(dateText)} ${dateText.slice(0, 4)}`;

/** The super admin's company holiday list: add, edit (rename or move to another day) and remove. Everyone else only reads it on the Holiday list page. */
export function HolidaysAdminCard() {
  const { session } = useAuth();
  const token = session!.accessToken;
  const queryClient = useQueryClient();
  const toast = useToast();
  const { holidays, query } = useHolidays();
  const today = companyToday();

  const [newDate, setNewDate] = useState("");
  const [newName, setNewName] = useState("");
  const [rowMode, setRowMode] = useState<RowMode>(null);

  // The same list feeds the Holiday list page and the attendance calendars, and the audit log shows the change at once.
  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["holidays"] });
    void queryClient.invalidateQueries({ queryKey: ["superadmin-audit-log"] });
  }

  const addMutation = useMutation({
    mutationFn: () => addHoliday(token, newDate, newName.trim()),
    onSuccess: (result) => {
      setNewDate("");
      setNewName("");
      toast.success(result.message);
      refresh();
    },
  });
  const editMutation = useMutation({
    mutationFn: (edit: { currentDate: string; newDate: string; name: string }) => updateHoliday(token, edit.currentDate, edit.newDate, edit.name.trim()),
    onSuccess: (result) => {
      setRowMode(null);
      toast.success(result.message);
      refresh();
    },
  });
  const removeMutation = useMutation({
    mutationFn: (holidayDate: string) => removeHoliday(token, holidayDate),
    onSuccess: (result) => {
      setRowMode(null);
      toast.success(result.message);
      refresh();
    },
  });

  function submitNewHoliday(event: FormEvent) {
    event.preventDefault();
    addMutation.mutate();
  }

  function submitEdit(event: FormEvent) {
    event.preventDefault();
    if (rowMode?.kind === "edit") {
      editMutation.mutate({ currentDate: rowMode.currentDate, newDate: rowMode.newDate, name: rowMode.name });
    }
  }

  // Starting something on one row drops the error left over from the last one.
  function startEdit(holiday: Holiday) {
    editMutation.reset();
    removeMutation.reset();
    setRowMode({ kind: "edit", currentDate: holiday.holiday_date, newDate: holiday.holiday_date, name: holiday.name });
  }

  function startRemove(holiday: Holiday) {
    editMutation.reset();
    removeMutation.reset();
    setRowMode({ kind: "remove", holidayDate: holiday.holiday_date });
  }

  function renderRow(holiday: Holiday) {
    if (rowMode?.kind === "edit" && rowMode.currentDate === holiday.holiday_date) {
      const canSave = rowMode.newDate !== "" && rowMode.name.trim() !== "" && !editMutation.isPending;
      return (
        <li key={holiday.holiday_date} className="rounded-lg border border-brand px-3 py-3 text-sm">
          <form onSubmit={submitEdit} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Holiday date
              <input type="date" value={rowMode.newDate} onChange={(event) => setRowMode({ ...rowMode, newDate: event.target.value })} className={`${INPUT} mt-1 block w-full`} />
            </label>
            <label className="text-sm">
              Holiday name
              <input
                value={rowMode.name}
                onChange={(event) => setRowMode({ ...rowMode, name: event.target.value })}
                maxLength={MAXIMUM_NAME_LENGTH}
                className={`${INPUT} mt-1 block w-full`}
              />
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button type="submit" disabled={!canSave} className={BUTTON_PRIMARY}>
                {editMutation.isPending ? "Saving..." : "Save"}
              </button>
              <button type="button" onClick={() => setRowMode(null)} className={BUTTON_QUIET}>
                Cancel
              </button>
            </div>
          </form>
          {editMutation.isError && <ErrorMessage message={describeError(editMutation.error)} />}
        </li>
      );
    }

    const isPast = holiday.holiday_date < today;
    const isConfirmingRemove = rowMode?.kind === "remove" && rowMode.holidayDate === holiday.holiday_date;
    const isRemoving = removeMutation.isPending && removeMutation.variables === holiday.holiday_date;
    return (
      <li key={holiday.holiday_date} className="rounded-lg border border-line px-3 py-2 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={isPast ? "opacity-60" : ""}>
            <span className="font-medium text-ink">{holiday.name}</span> <span className="text-ink-2">{formatHolidayDate(holiday.holiday_date)}</span>{" "}
            {isPast && <Badge>Past</Badge>}
          </span>
          {!isConfirmingRemove && (
            <span className="flex items-center gap-3 text-xs">
              <button type="button" aria-label={`Edit ${holiday.name}`} onClick={() => startEdit(holiday)} className="text-ink-2 underline">
                Edit
              </button>
              <button type="button" aria-label={`Remove ${holiday.name}`} onClick={() => startRemove(holiday)} className="text-bad underline">
                Remove
              </button>
            </span>
          )}
        </div>
        {isConfirmingRemove && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink-2">Remove {holiday.name} from the holiday list?</span>
            <button type="button" disabled={isRemoving} onClick={() => removeMutation.mutate(holiday.holiday_date)} className="btn btn-sm btn-bad">
              {isRemoving ? "Removing..." : "Yes, remove"}
            </button>
            <button type="button" onClick={() => setRowMode(null)} className="text-sm text-ink-3 underline">
              Cancel
            </button>
          </div>
        )}
      </li>
    );
  }

  return (
    <Card label="Company holidays">
      <CardTitle>Company holidays</CardTitle>
      <p className="mb-3 text-sm text-ink-2">
        The holidays everyone sees on the Holiday list page and on the attendance calendars. Every change is recorded in the audit log below.
      </p>
      {query.isPending && <p className="text-sm text-ink-3">Loading...</p>}
      {query.isError && <ErrorMessage message={describeError(query.error)} />}
      {query.data && holidays.length === 0 && <p className="mb-3 text-sm text-ink-3">No holidays have been added yet.</p>}
      {holidays.length > 0 && <ul className="mb-3 space-y-1.5">{holidays.map(renderRow)}</ul>}
      {removeMutation.isError && <ErrorMessage message={describeError(removeMutation.error)} />}

      <form onSubmit={submitNewHoliday} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Holiday date
          <input type="date" value={newDate} onChange={(event) => setNewDate(event.target.value)} className={`${INPUT} mt-1 block w-full`} />
        </label>
        <label className="text-sm">
          Holiday name
          <input value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={MAXIMUM_NAME_LENGTH} className={`${INPUT} mt-1 block w-full`} />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={addMutation.isPending || newDate === "" || newName.trim() === ""} className={BUTTON_PRIMARY}>
            {addMutation.isPending ? "Adding..." : "Add holiday"}
          </button>
        </div>
      </form>
      {addMutation.isError && <ErrorMessage message={describeError(addMutation.error)} />}
    </Card>
  );
}
