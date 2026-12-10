"use client";

import { Check, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { GolfContactFields } from "@/components/community/GolfBookingFields";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { golfTimeRange, type GolfContact, type GolfSelection, type GolfSlot } from "@/lib/golf";
import { isValidEmail } from "@/lib/utils";
import { golfBookingDateLabel, golfPlayerLabel, golfSessionLabel } from "./golfBookingLabels";

export function GolfBookingDetails({ selection, slot }: { selection: GolfSelection; slot: GolfSlot }) {
  return (
    <div>
      <p className="text-sm font-medium">{golfBookingDateLabel(selection.date)}</p>
      <p className="mt-0.5 font-semibold">{golfTimeRange(slot)} <span className="text-xs font-normal">Edmonton time</span></p>
      <p className="mt-1 text-sm">{golfSessionLabel(selection.holes)} · {golfPlayerLabel(selection.players)}</p>
    </div>
  );
}

function contactErrors(contact: GolfContact) {
  const errors: Partial<Record<keyof GolfContact, string>> = {};
  const firstName = contact.first_name.trim();
  const lastName = contact.last_name.trim();
  const phone = contact.phone.trim();
  const digits = phone.replace(/\D/g, "");
  const email = contact.email.trim();
  if (!firstName) errors.first_name = "Enter your first name.";
  else if ([...firstName].length > 120) errors.first_name = "Enter a first name with 120 characters or fewer.";
  if (!lastName) errors.last_name = "Enter your last name.";
  else if ([...lastName].length > 120) errors.last_name = "Enter a last name with 120 characters or fewer.";
  if (!phone) errors.phone = "Enter your phone number.";
  else if (!/^\+?[(0-9][0-9(). -]*$/.test(phone) || phone.length > 40 || digits.length < 7 || digits.length > 15) {
    errors.phone = "Enter a valid phone number with 7 to 15 digits.";
  }
  if (!email) errors.email = "Enter your email address.";
  else if (email.length > 254 || !isValidEmail(email)) errors.email = "Enter a valid email address.";
  return errors;
}

export function GolfBookingConfirmation({
  selection, slot, contact, busy, error, onContact, onClose, onConfirm,
}: {
  selection: GolfSelection;
  slot: GolfSlot;
  contact: GolfContact;
  busy: boolean;
  error: string;
  onContact: (contact: GolfContact) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [attempted, setAttempted] = useState(false);
  const errors = contactErrors(contact);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    if (Object.keys(errors).length === 0) onConfirm();
  }

  return (
    <Modal open title="Reserve Your Tee Time" headerTone="dark" onClose={() => { if (!busy) onClose(); }}>
      <div className="bg-[#e9f1f6] px-5 py-4 text-[#1d3858] sm:px-6">
        <GolfBookingDetails selection={selection} slot={slot} />
      </div>
      <form noValidate onSubmit={submit} className="p-5 sm:p-6">
        <fieldset disabled={busy}>
          <GolfContactFields contact={contact} onChange={onContact} required errors={attempted ? errors : undefined} />
        </fieldset>
        {attempted && Object.keys(errors).length > 0 && (
          <p role="alert" className="mt-3 text-sm text-danger">Check the highlighted fields to continue.</p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <p className="mt-4 rounded-xl bg-cream px-3 py-2.5 text-sm text-ink/70">
          No account is required to book a tee time.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}><X size={18} aria-hidden />Cancel</Button>
          <Button type="submit" variant="navy" disabled={busy}><Check size={18} aria-hidden />{busy ? "Confirming…" : "Confirm Reservation"}</Button>
        </div>
      </form>
    </Modal>
  );
}
