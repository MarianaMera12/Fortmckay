"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cancelReservation, listReservations } from "@/lib/queries/classes";
import { adminMoveGolfReservation, listUpcomingGolfSlots } from "@/lib/queries/golf";
import {
  AlreadyReservedError,
  ClassFullError,
  ClassPastError,
} from "@/lib/queries/reservations";
import type { ClassWithCount, Reservation } from "@/lib/types";
import { MONTHS, formatTime } from "@/lib/utils";

export function ReservationsModal({
  gymClass,
  onClose,
  onChanged,
}: {
  gymClass: ClassWithCount | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Golf only: move a booking to another slot.
  const [moving, setMoving] = useState<string | null>(null);
  const [slots, setSlots] = useState<ClassWithCount[]>([]);
  const [target, setTarget] = useState("");

  useEffect(() => {
    if (!gymClass) return;
    let active = true;
    setRows([]);
    setError("");
    setMoving(null);
    setLoading(true);
    listReservations(gymClass.id)
      .then((reservations) => {
        if (active) setRows(reservations);
      })
      .catch(() => {
        if (active) setError("Could not load reservations. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gymClass?.id]);

  async function cancel(row: Reservation) {
    if (!confirm(`Cancel ${row.name}'s reservation?`)) return;
    setBusyId(row.id);
    setError("");
    try {
      await cancelReservation(row.id);
      setRows((current) => current.filter((reservation) => reservation.id !== row.id));
      onChanged();
    } catch {
      setError("Could not cancel this reservation. Please refresh and try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function startMove(row: Reservation) {
    setError("");
    setTarget("");
    setMoving(row.id);
    try {
      setSlots(await listUpcomingGolfSlots());
    } catch {
      setError("Could not load the available slots. Please try again.");
      setMoving(null);
    }
  }

  async function confirmMove(row: Reservation) {
    if (!target) return;
    setBusyId(row.id);
    setError("");
    try {
      await adminMoveGolfReservation(row.id, target);
      setRows((current) => current.filter((reservation) => reservation.id !== row.id));
      setMoving(null);
      onChanged();
    } catch (e) {
      setError(
        e instanceof ClassFullError
          ? "That slot is full."
          : e instanceof ClassPastError
          ? "That slot has already started."
          : e instanceof AlreadyReservedError
          ? "This person already has a booking in that slot."
          : "Could not move this reservation. Please refresh and try again."
      );
    } finally {
      setBusyId(null);
    }
  }

  if (!gymClass) return null;

  const isGolf = gymClass.kind === "golf";

  return (
    <Modal
      open
      title={gymClass.name}
      subtitle={`${gymClass.date} · ${formatTime(gymClass.start_time)} – ${formatTime(
        gymClass.end_time
      )}${isGolf ? "" : ` · ${gymClass.instructor}`}`}
      onClose={onClose}
    >
      <p className="mb-3 text-sm text-black/50">
        {rows.length} of {gymClass.capacity} spots reserved
      </p>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <ul className="divide-y divide-black/5">
        {rows.map((r) => {
          const options = slots.filter(
            (s) => s.id !== gymClass.id && s.reserved < s.capacity
          );
          return (
            <li key={r.id} className="py-2.5 text-[14.5px]">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  {r.name}
                  <span className="block break-words text-[12.5px] text-black/45">
                    {r.phone} · {r.email}
                  </span>
                </span>
                <span className="flex shrink-0 gap-2">
                  {isGolf && (
                    <Button
                      variant="ghost"
                      className="px-3 text-sm"
                      disabled={busyId !== null}
                      onClick={() => void startMove(r)}
                    >
                      Move
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    className="px-3 text-sm"
                    disabled={busyId !== null}
                    onClick={() => void cancel(r)}
                  >
                    {busyId === r.id && moving !== r.id ? "Cancelling…" : "Cancel"}
                  </Button>
                </span>
              </div>

              {moving === r.id && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-black/10 bg-cream px-3 text-[14.5px] text-ink outline-none focus:border-blue"
                  >
                    <option value="">
                      {options.length === 0 ? "No other open slots" : "Move to…"}
                    </option>
                    {options.map((s) => {
                      const d = new Date(`${s.date}T12:00:00`);
                      return (
                        <option key={s.id} value={s.id}>
                          {MONTHS[d.getMonth()]} {d.getDate()} · {formatTime(s.start_time)} –{" "}
                          {formatTime(s.end_time)} · {s.name} ({s.capacity - s.reserved} left)
                        </option>
                      );
                    })}
                  </select>
                  <Button
                    variant="ghost"
                    className="px-3 text-sm"
                    onClick={() => setMoving(null)}
                  >
                    Back
                  </Button>
                  <Button
                    variant="gold"
                    className="px-3 text-sm"
                    disabled={!target || busyId !== null}
                    onClick={() => void confirmMove(r)}
                  >
                    {busyId === r.id ? "Moving…" : "Confirm move"}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
        {!loading && rows.length === 0 && !error && (
          <li className="py-6 text-center text-sm text-black/40">No reservations yet.</li>
        )}
        {loading && (
          <li className="py-6 text-center text-sm text-black/40">Loading reservations…</li>
        )}
      </ul>
    </Modal>
  );
}
