import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addWhatsappNumber, getWhatsappNumbers, removeWhatsappNumber, sendWhatsappReportNow, setWhatsappNumberActive, updateWhatsappNumber } from "../api/superadmin";
import type { WhatsAppReportNumber } from "../api/types";
import { useAuth } from "../app/AuthContext";
import { ErrorMessage } from "./ErrorMessage";
import { useToast } from "./Toast";
import { Badge, BUTTON_PRIMARY, BUTTON_QUIET, Card, CardTitle, INPUT } from "./ui";
import { describeError } from "../lib/errors";
import { buildWhatsappNumber, splitSavedNumber } from "../lib/phone";

const MAXIMUM_NUMBERS = 10;
const QUERY_KEY = ["superadmin-whatsapp-numbers"];

// A number is on unless the server says otherwise (a server that has not run sql/23 yet sends no is_active at all).
const isSwitchedOn = (number: WhatsAppReportNumber) => number.is_active !== false;

// What one row is doing besides showing the number: being edited, or waiting for "yes, delete".
type RowMode = { kind: "edit"; id: number; label: string; phone: string; hasIndiaPrefix: boolean } | { kind: "delete"; id: number } | null;

/** The phone number box with a fixed "+91" in front of it, so only the 10 digits are typed (a full "+..." number of another country still works). */
function PhoneNumberField({ value, onChange, hasIndiaPrefix = true }: { value: string; onChange: (text: string) => void; hasIndiaPrefix?: boolean }) {
  const inputId = useId();
  return (
    <div className="text-sm">
      <label htmlFor={inputId}>Phone number</label>
      <div className="mt-1 flex">
        {hasIndiaPrefix && (
          <span className="inline-flex items-center rounded-l-xl border border-r-0 border-line bg-surface-2 px-3 text-ink-2" data-testid="phone-country-code">
            +91
          </span>
        )}
        <input id={inputId} value={value} onChange={(event) => onChange(event.target.value)} inputMode="tel" className={`${INPUT} block w-full ${hasIndiaPrefix ? "rounded-l-none" : ""}`} />
      </div>
    </div>
  );
}

/** The super admin's list of WhatsApp numbers that get the twice-daily HR report: add, edit, switch off or on, delete. */
export function WhatsappNumbersCard() {
  const { session } = useAuth();
  const token = session!.accessToken;
  const queryClient = useQueryClient();
  const toast = useToast();

  const numbersQuery = useQuery({ queryKey: QUERY_KEY, queryFn: () => getWhatsappNumbers(token) });
  const numbers = numbersQuery.data ?? [];
  const switchedOnCount = numbers.filter(isSwitchedOn).length;
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const [newLabel, setNewLabel] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [rowMode, setRowMode] = useState<RowMode>(null);

  const addMutation = useMutation({
    mutationFn: (fullNumber: string) => addWhatsappNumber(token, newLabel.trim(), fullNumber),
    onSuccess: () => {
      setNewLabel("");
      setNewPhone("");
      refresh();
    },
  });
  const editMutation = useMutation({
    mutationFn: (edit: { id: number; label: string; phone: string }) => updateWhatsappNumber(token, edit.id, edit.label.trim(), edit.phone.trim()),
    onSuccess: (saved) => {
      setRowMode(null);
      toast.success(`${saved.label} saved`);
      refresh();
    },
  });
  const switchMutation = useMutation({
    mutationFn: (change: { id: number; isActive: boolean }) => setWhatsappNumberActive(token, change.id, change.isActive),
    onSuccess: (saved) => {
      toast.success(`${saved.label} ${saved.is_active === false ? "disabled" : "enabled"}`);
      refresh();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (numberId: number) => removeWhatsappNumber(token, numberId),
    onSuccess: () => {
      setRowMode(null);
      refresh();
    },
  });
  const sendNowMutation = useMutation({ mutationFn: () => sendWhatsappReportNow(token) });

  const newFullNumber = buildWhatsappNumber(newPhone);

  function submitNewNumber(event: FormEvent) {
    event.preventDefault();
    if (newFullNumber) {
      addMutation.mutate(newFullNumber);
    }
  }

  function submitEdit(event: FormEvent) {
    event.preventDefault();
    const fullNumber = rowMode?.kind === "edit" ? buildWhatsappNumber(rowMode.phone) : null;
    if (rowMode?.kind === "edit" && fullNumber) {
      editMutation.mutate({ id: rowMode.id, label: rowMode.label, phone: fullNumber });
    }
  }

  // Starting something on one row drops the error left over from the last one.
  function startEdit(number: WhatsAppReportNumber) {
    editMutation.reset();
    deleteMutation.reset();
    const { hasIndiaPrefix, typed } = splitSavedNumber(number.phone_number);
    setRowMode({ kind: "edit", id: number.id, label: number.label, phone: typed, hasIndiaPrefix });
  }

  function startDelete(number: WhatsAppReportNumber) {
    editMutation.reset();
    deleteMutation.reset();
    setRowMode({ kind: "delete", id: number.id });
  }

  function renderRow(number: WhatsAppReportNumber) {
    const isOn = isSwitchedOn(number);
    const isSwitching = switchMutation.isPending && switchMutation.variables?.id === number.id;
    const isDeleting = deleteMutation.isPending && deleteMutation.variables === number.id;

    if (rowMode?.kind === "edit" && rowMode.id === number.id) {
      const canSave = rowMode.label.trim() !== "" && buildWhatsappNumber(rowMode.phone) !== null && !editMutation.isPending;
      return (
        <li key={number.id} className="rounded-lg border border-brand px-3 py-3 text-sm">
          <form onSubmit={submitEdit} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Label
              <input
                value={rowMode.label}
                onChange={(event) => setRowMode({ ...rowMode, label: event.target.value })}
                maxLength={100}
                className={`${INPUT} mt-1 block w-full`}
              />
            </label>
            <PhoneNumberField value={rowMode.phone} hasIndiaPrefix={rowMode.hasIndiaPrefix} onChange={(text) => setRowMode({ ...rowMode, phone: text })} />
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

    const isConfirmingDelete = rowMode?.kind === "delete" && rowMode.id === number.id;
    return (
      <li key={number.id} className="rounded-lg border border-line px-3 py-2 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={isOn ? "" : "opacity-60"}>
            <span className="font-medium text-ink">{number.label}</span> <span className="text-ink-2">{number.phone_number}</span>{" "}
            {!isOn && <Badge>Disabled</Badge>}
          </span>
          {!isConfirmingDelete && (
            <span className="flex items-center gap-3 text-xs">
              <button
                type="button"
                aria-label={`${isOn ? "Disable" : "Enable"} ${number.label}`}
                disabled={isSwitching}
                onClick={() => switchMutation.mutate({ id: number.id, isActive: !isOn })}
                className="text-ink-2 underline disabled:opacity-60"
              >
                {isSwitching ? (isOn ? "Disabling..." : "Enabling...") : isOn ? "Disable" : "Enable"}
              </button>
              <button type="button" aria-label={`Edit ${number.label}`} onClick={() => startEdit(number)} className="text-ink-2 underline">
                Edit
              </button>
              <button type="button" aria-label={`Delete ${number.label}`} onClick={() => startDelete(number)} className="text-bad underline">
                Delete
              </button>
            </span>
          )}
        </div>
        {isConfirmingDelete && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink-2">Delete {number.label} from the list? This cannot be undone.</span>
            <button type="button" disabled={isDeleting} onClick={() => deleteMutation.mutate(number.id)} className="btn btn-sm btn-bad">
              {isDeleting ? "Deleting..." : "Yes, delete"}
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
    <Card label="WhatsApp report numbers">
      <CardTitle>Daily WhatsApp report</CardTitle>
      <p className="mb-3 text-sm text-ink-2">
        Numbers on this list get attendance, leave and WFH for the day, sent at 11am and 5pm. A disabled number stays on the list but gets no report. You can
        keep up to 10 numbers, disabled ones included; delete one to make room for another.
      </p>
      {numbersQuery.isLoading && <p className="text-sm text-ink-3">Loading...</p>}
      {numbersQuery.isError && <ErrorMessage message={describeError(numbersQuery.error)} />}
      {numbersQuery.data && numbers.length === 0 && <p className="text-sm text-ink-3">No numbers added yet.</p>}
      {numbers.length > 0 && <ul className="mb-3 space-y-1.5">{numbers.map(renderRow)}</ul>}
      {switchMutation.isError && <ErrorMessage message={describeError(switchMutation.error)} />}
      {deleteMutation.isError && <ErrorMessage message={describeError(deleteMutation.error)} />}
      {numbers.length > 0 && switchedOnCount === 0 && <p className="mb-3 text-sm text-ink-3">Every number is disabled, so no report will be sent.</p>}

      <form onSubmit={submitNewNumber} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Label
          <input value={newLabel} onChange={(event) => setNewLabel(event.target.value)} maxLength={100} className={`${INPUT} mt-1 block w-full`} />
        </label>
        <PhoneNumberField value={newPhone} onChange={setNewPhone} />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={addMutation.isPending || numbers.length >= MAXIMUM_NUMBERS || newFullNumber === null} className={BUTTON_PRIMARY}>
            {addMutation.isPending ? "Adding..." : "Add number"}
          </button>
          <button type="button" disabled={sendNowMutation.isPending || switchedOnCount === 0} onClick={() => sendNowMutation.mutate()} className={BUTTON_QUIET}>
            {sendNowMutation.isPending ? "Sending..." : "Send report now"}
          </button>
        </div>
      </form>
      {addMutation.isError && <ErrorMessage message={describeError(addMutation.error)} />}
      {sendNowMutation.isError && <ErrorMessage message={describeError(sendNowMutation.error)} />}
      {sendNowMutation.data && sendNowMutation.data.length === 0 && <p className="mt-3 text-sm text-ink-3">No report was sent because no number is enabled.</p>}
      {sendNowMutation.data && sendNowMutation.data.length > 0 && (
        <ul className="mt-3 space-y-1" data-testid="whatsapp-send-now-results">
          {sendNowMutation.data.map((result) => (
            <li key={result.phone_number} className="text-sm">
              <span className={result.ok ? "text-ink-2" : "text-bad"}>
                {result.label} ({result.phone_number}): {result.ok ? "Sent" : result.error ?? "Failed"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
