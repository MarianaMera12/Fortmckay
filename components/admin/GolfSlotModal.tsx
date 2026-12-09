"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import {
  GOLF_HOURS,
  GOLF_MAX_PLAYERS,
  GolfOverlapError,
  createGolfSlot,
  golfEndTime,
  holesOf,
  updateGolfSlot,
  type GolfHoles,
} from "@/lib/queries/golf";
import type { ClassWithCount } from "@/lib/types";
import { formatTime, toISODate } from "@/lib/utils";

interface Props {
  open: boolean;
  slot: ClassWithCount | null;
  defaultDate: string;
  onClose: () => void;
  onSaved: () => void;
}

export function GolfSlotModal({ open, slot, defaultDate, onClose, onSaved }: Props) {
  const [date, setDate] = useState(defaultDate);
  const [start, setStart] = useState("09:00");
  const [holes, setHoles] = useState<"9" | "18">("9");
  const [capacity, setCapacity] = useState(String(GOLF_MAX_PLAYERS));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const today = toISODate(new Date());

  useEffect(() => {
    setError("");
    if (slot) {
      setDate(slot.date);
      setStart(slot.start_time.slice(0, 5));
      setHoles(String(holesOf(slot)) as "9" | "18");
      setCapacity(String(slot.capacity));
    } else {
      setDate(defaultDate);
      setStart("09:00");
      setHoles("9");
      setCapacity(String(GOLF_MAX_PLAYERS));
    }
  }, [slot, open, defaultDate]);

  const holesNum = Number(holes) as GolfHoles;
  const end = golfEndTime(start, holesNum);

  async function save() {
    const cap = Number(capacity);
    if (!date || !start) {
      setError("Date and start time are required.");
      return;
    }
    if (!slot && date < today) {
      setError("The date can't be in the past.");
      return;
    }
    if (!end) {
      setError("This session would run past midnight. Pick an earlier start time.");
      return;
    }
    if (!Number.isInteger(cap) || cap < 1 || cap > GOLF_MAX_PLAYERS) {
      setError(`Players per session must be between 1 and ${GOLF_MAX_PLAYERS}.`);
      return;
    }
    setBusy(true);
    try {
      const input = { date, start_time: start, holes: holesNum, capacity: cap };
      if (slot) await updateGolfSlot(slot.id, input);
      else await createGolfSlot(input);
      onSaved();
    } catch (e) {
      setError(
        e instanceof GolfOverlapError
          ? "That time overlaps another golf session. Pick a time that doesn't."
          : "Could not save the session. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title={slot ? "Edit golf session" : "Add a golf session"}
      subtitle="9 holes lasts 2 hours, 18 holes lasts 4 hours."
      onClose={onClose}
    >
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field
          label="Date"
          type="date"
          value={date}
          onChange={setDate}
          min={slot ? undefined : today}
        />
        <Field label="Start time" type="time" value={start} onChange={setStart} />
        <SelectField
          label="Round length"
          value={holes}
          onChange={setHoles}
          options={[
            { value: "9", label: `9 holes (${GOLF_HOURS[9]} hours)` },
            { value: "18", label: `18 holes (${GOLF_HOURS[18]} hours)` },
          ]}
        />
        <Field
          label={`Max players (up to ${GOLF_MAX_PLAYERS})`}
          type="number"
          value={capacity}
          onChange={setCapacity}
        />
      </div>

      <p className="mt-3.5 text-[13.5px] text-black/55">
        {end
          ? `Runs ${formatTime(start)} – ${formatTime(end)}.`
          : "This session would run past midnight."}
      </p>
      {error && <p className="mt-2 text-[13.5px] text-danger">{error}</p>}

      <div className="mt-6 flex gap-3">
        <Button variant="ghost" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button className="flex-1" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save session"}
        </Button>
      </div>
    </Modal>
  );
}
