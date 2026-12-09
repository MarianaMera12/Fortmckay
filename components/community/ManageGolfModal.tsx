"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import {
  cancelMyGolfReservation,
  findMyGolfReservations,
  listUpcomingGolfSlots,
  moveMyGolfReservation,
  ReservationNotFoundError,
  SameSlotError,
  type MyGolfReservation,
} from "@/lib/queries/golf";
import {
  AlreadyReservedError,
  ClassFullError,
  ClassPastError,
} from "@/lib/queries/reservations";
import type { ClassWithCount } from "@/lib/types";
import { MONTHS, formatTime, isValidEmail } from "@/lib/utils";

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function describe(e: unknown): string {
  if (e instanceof ReservationNotFoundError)
    return "That booking can no longer be changed. It may have already started or been cancelled.";
  if (e instanceof ClassFullError) return "Sorry, that session just filled up. Please pick another one.";
  if (e instanceof ClassPastError) return "That session has already started.";
  if (e instanceof AlreadyReservedError)
    return "You already have a booking in that session with this email.";
  if (e instanceof SameSlotError) return "That's already your booked time. Pick a different one.";
  return "Something went wrong. Please try again.";
}

export function ManageGolfModal({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  /** Called after a booking was cancelled or moved, so the calendar can refresh. */
  onChanged: () => void;
}) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bookings, setBookings] = useState<MyGolfReservation[] | null>(null);
  const [slots, setSlots] = useState<ClassWithCount[]>([]);
  const [changing, setChanging] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    setEmail("");
    setPhone("");
    setBookings(null);
    setChanging(null);
    setTarget("");
    setError("");
    setNotice("");
  }, [open]);

  if (!open) return null;

  async function search(keepNotice = false) {
    setError("");
    if (!keepNotice) setNotice("");
    if (!isValidEmail(email)) {
      setError("That email address doesn't look right.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 7) {
      setError("Please enter the phone number you booked with.");
      return;
    }
    setBusy(true);
    try {
      setBookings(await findMyGolfReservations(email.trim(), phone.trim()));
    } catch {
      setError("Could not look up your bookings. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function startChange(b: MyGolfReservation) {
    setError("");
    setNotice("");
    setTarget("");
    setChanging(b.reservation_id);
    try {
      setSlots(await listUpcomingGolfSlots());
    } catch {
      setError("Could not load the available times. Please try again.");
      setChanging(null);
    }
  }

  async function cancel(b: MyGolfReservation) {
    if (!confirm(`Cancel your ${b.slot_name} session on ${dayLabel(b.slot_date)}?`)) return;
    setBusy(true);
    setError("");
    try {
      await cancelMyGolfReservation(b.reservation_id, email.trim(), phone.trim());
      setNotice("Your booking was cancelled.");
      onChanged();
      await search(true);
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirmMove(b: MyGolfReservation) {
    if (!target) {
      setError("Pick the new time first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await moveMyGolfReservation(b.reservation_id, email.trim(), phone.trim(), target);
      setNotice("Your booking was moved to the new time.");
      setChanging(null);
      onChanged();
      await search(true);
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Manage my booking"
      subtitle="Enter the email and phone you used to book."
      onClose={onClose}
    >
      {bookings === null ? (
        <>
          <div className="flex flex-col gap-3.5">
            <Field label="Email" type="email" value={email} onChange={setEmail} />
            <Field label="Phone number" type="tel" value={phone} onChange={setPhone} />
          </div>
          {error && <p className="mt-3.5 text-[13.5px] text-danger">{error}</p>}
          <div className="mt-6 flex gap-3">
            <Button variant="ghost" className="flex-1" onClick={onClose}>
              Close
            </Button>
            <Button className="flex-1" disabled={busy} onClick={() => void search()}>
              {busy ? "Looking…" : "Find my bookings"}
            </Button>
          </div>
        </>
      ) : (
        <>
          {notice && <p className="mb-3 text-[13.5px] text-ok">{notice}</p>}
          {error && <p role="alert" className="mb-3 text-[13.5px] text-danger">{error}</p>}

          {bookings.length === 0 ? (
            <p className="py-6 text-center text-[14.5px] text-black/45">
              No upcoming golf bookings found for that email and phone. Check that both
              match exactly what you used when booking.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {bookings.map((b) => {
                const options = slots.filter(
                  (s) => s.id !== b.class_id && s.reserved < s.capacity
                );
                return (
                  <li key={b.reservation_id} className="rounded-xl border border-black/10 p-3.5">
                    <p className="text-base font-medium">{b.slot_name}</p>
                    <p className="text-[13.5px] text-black/55">
                      {dayLabel(b.slot_date)} · {formatTime(b.slot_start)} –{" "}
                      {formatTime(b.slot_end)}
                    </p>

                    {changing === b.reservation_id ? (
                      <div className="mt-3 flex flex-col gap-2.5">
                        <label className="flex flex-col gap-1.5 text-[13.5px] text-black/55">
                          New time
                          <select
                            value={target}
                            onChange={(e) => setTarget(e.target.value)}
                            className="min-h-[44px] rounded-xl border border-black/10 bg-cream px-3 text-[15px] text-ink outline-none focus:border-blue"
                          >
                            <option value="">Select a session…</option>
                            {options.map((s) => (
                              <option key={s.id} value={s.id}>
                                {dayLabel(s.date)} · {formatTime(s.start_time)} –{" "}
                                {formatTime(s.end_time)} · {s.name} ({s.capacity - s.reserved} left)
                              </option>
                            ))}
                          </select>
                        </label>
                        {options.length === 0 && (
                          <p className="text-[13px] text-black/45">
                            There are no other open sessions right now.
                          </p>
                        )}
                        <div className="flex gap-2.5">
                          <Button
                            variant="ghost"
                            className="flex-1"
                            disabled={busy}
                            onClick={() => setChanging(null)}
                          >
                            Back
                          </Button>
                          <Button
                            variant="gold"
                            className="flex-1"
                            disabled={busy || !target}
                            onClick={() => void confirmMove(b)}
                          >
                            {busy ? "Moving…" : "Move my booking"}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex gap-2.5">
                        <Button
                          variant="ghost"
                          className="flex-1"
                          disabled={busy}
                          onClick={() => void startChange(b)}
                        >
                          Change time
                        </Button>
                        <Button
                          variant="danger"
                          className="flex-1"
                          disabled={busy}
                          onClick={() => void cancel(b)}
                        >
                          Cancel booking
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-6 flex gap-3">
            <Button variant="ghost" className="flex-1" onClick={() => setBookings(null)}>
              Look up another
            </Button>
            <Button className="flex-1" onClick={onClose}>
              Done
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
