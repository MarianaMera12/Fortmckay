"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { createGymClassReservationAction } from "@/lib/actions/gym";
import type { ClassWithCount, ReservationInput } from "@/lib/types";
import { formatTime, isValidEmail } from "@/lib/utils";

const EMPTY: ReservationInput = { name: "", phone: "", email: "" };

export function ReserveModal({
  gymClass,
  onClose,
  onReserved,
  onBooked,
}: {
  gymClass: ClassWithCount | null;
  onClose: () => void;
  onReserved: () => void;
  /** Fires the moment the booking succeeds, so the schedule's counter can refresh behind the modal. */
  onBooked?: () => void;
}) {
  const [form, setForm] = useState<ReservationInput>(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [confirmation, setConfirmation] = useState<{ emailSent: boolean } | null>(null);

  useEffect(() => {
    setForm(EMPTY);
    setError("");
    setConfirmation(null);
  }, [gymClass]);

  if (!gymClass) return null;
  const classId = gymClass.id;

  async function submit() {
    if (submitting.current) return;
    if (!form.name.trim() || !form.phone.trim() || !form.email.trim()) {
      setError("Please fill in your name, phone and email.");
      return;
    }
    if (!isValidEmail(form.email.trim())) {
      setError("That email address doesn't look right.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await createGymClassReservationAction(classId, form);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setConfirmation(result);
      onBooked?.();
    } catch {
      setError("Could not verify your reservation. Please contact reception before trying again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (confirmation) {
    return (
      <Modal open title="Reservation confirmed" onClose={onReserved}>
        <div className="flex flex-col items-center gap-3.5 py-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gold text-2xl text-white">
            <Check size={28} aria-hidden />
          </span>
          <p className="max-w-xs text-lg font-medium">Your spot is saved.</p>
          <p className="max-w-xs text-[15.5px] text-black/70">
            {gymClass.name} — {gymClass.date} at {formatTime(gymClass.start_time)}.
          </p>
          <p className="max-w-xs text-[13.5px] text-black/50">
            {confirmation.emailSent
              ? "Your confirmation email was submitted for delivery. See you there!"
              : "Your spot is still reserved. We couldn't confirm that the email was sent."}
          </p>
          <Button className="mt-2" onClick={onReserved}>
            <Check size={18} aria-hidden />
            Done
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      title="Reserve your spot"
      subtitle={`${gymClass.name} · ${formatTime(gymClass.start_time)} · ${gymClass.instructor}`}
      onClose={() => { if (!busy) onClose(); }}
    >
      <div className="flex flex-col gap-3.5">
        <Field
          label="Full name"
          value={form.name}
          onChange={(v) => setForm((f) => ({ ...f, name: v }))}
        />
        <Field
          label="Phone number"
          type="tel"
          value={form.phone}
          onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
        />
        <Field
          label="Email"
          type="email"
          value={form.email}
          onChange={(v) => setForm((f) => ({ ...f, email: v }))}
        />
      </div>

      {error && <p className="mt-3.5 text-[13.5px] text-danger">{error}</p>}

      <div className="mt-6 flex gap-3">
        <Button variant="ghost" className="flex-1" disabled={busy} onClick={onClose}>
          <X size={18} aria-hidden />
          Cancel
        </Button>
        <Button className="flex-1" disabled={busy} onClick={() => void submit()}>
          <Check size={18} className="shrink-0" aria-hidden />
          {busy ? "Reserving…" : "Confirm reservation"}
        </Button>
      </div>
    </Modal>
  );
}
