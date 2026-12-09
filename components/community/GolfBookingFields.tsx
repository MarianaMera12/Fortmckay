"use client";

import { useEffect, useState } from "react";
import { Field, SelectField } from "@/components/ui/Field";
import {
  GOLF_MAX_PLAYERS,
  GOLF_PACKAGES,
  golfRoundLabel,
  golfTimeRange,
  type GolfContact,
  type GolfResource,
  type GolfSelection,
  type GolfSlot,
} from "@/lib/golf";
import { getGolfAvailability, golfError } from "@/lib/queries/golf";

const stateLabels: Record<string, string> = {
  reserved: "Reserved",
  insufficient_time: "Insufficient time left",
  unavailable: "Unavailable",
};

const contactFields = [
  { key: "first_name", label: "First name", type: "text", autoComplete: "given-name" },
  { key: "last_name", label: "Last name", type: "text", autoComplete: "family-name" },
  { key: "phone", label: "Phone number", type: "tel", autoComplete: "tel" },
  { key: "email", label: "Email address", type: "email", autoComplete: "email" },
] as const;

export function GolfContactFields({
  contact,
  onChange,
  required = false,
  errors,
}: {
  contact: GolfContact;
  onChange: (contact: GolfContact) => void;
  required?: boolean;
  errors?: Partial<Record<keyof GolfContact, string>>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {contactFields.map(({ key, label, type, autoComplete }) => (
        <Field key={key} label={label} type={type} value={contact[key]} required={required}
          autoComplete={required ? autoComplete : undefined} error={errors?.[key]}
          onChange={(value) => onChange({ ...contact, [key]: value })} />
      ))}
    </div>
  );
}

export function GolfBookingFields({
  selection,
  resources,
  minDate,
  excludeId,
  revision,
  onChange,
}: {
  selection: GolfSelection;
  resources: Pick<GolfResource, "id" | "name" | "capacity">[];
  minDate?: string;
  excludeId?: string;
  revision: number;
  onChange: (selection: GolfSelection) => void;
}) {
  const { date, resourceId, holes, players, startAt } = selection;
  const resource = resources.find(({ id }) => id === resourceId);
  const [result, setResult] = useState<{ key: string; slots: GolfSlot[]; error?: string }>();
  const key = [date, resourceId, holes, players, excludeId, revision].join("|");
  const slots = result?.key === key ? result.slots : [];
  const selectedSlot = slots.find((slot) => slot.start_at === startAt);
  const loading = Boolean(date && resource && result?.key !== key);
  const error = result?.key === key ? result.error : "";

  useEffect(() => {
    if (!resourceId || !date) return;
    let active = true;
    getGolfAvailability({ date, resourceId, holes, players }, excludeId)
      .then((data) => {
        if (active) setResult({ key, slots: data });
      })
      .catch((failure) => {
        if (active) setResult({ key, slots: [], error: golfError(failure, "Could not load available times.") });
      });
    return () => { active = false; };
  }, [date, resourceId, holes, players, excludeId, key]);

  const playerOptions = Array.from({ length: Math.min(resource?.capacity ?? GOLF_MAX_PLAYERS, GOLF_MAX_PLAYERS) }, (_, index) => {
    const value = String(index + 1);
    return { value, label: value };
  });

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date (Edmonton time)" type="date" min={minDate} value={date}
          onChange={(date) => onChange({ ...selection, date, startAt: "" })} />
        <SelectField label="Simulator bay" value={resourceId} options={[
          { value: "", label: "Choose a bay" },
          ...resources.map(({ id, name }) => ({ value: id, label: name })),
        ]} onChange={(resourceId) => {
          const capacity = resources.find(({ id }) => id === resourceId)?.capacity ?? 4;
          onChange({ ...selection, resourceId, players: Math.min(players, capacity), startAt: "" });
        }} />
        <SelectField label="Number of holes" value={String(holes)} options={[
          { value: "9", label: golfRoundLabel(9) },
          { value: "18", label: golfRoundLabel(18) },
        ]} onChange={(value) => onChange({ ...selection, holes: value === "18" ? 18 : 9, startAt: "" })} />
        <SelectField label="Number of players" value={String(players)} options={playerOptions}
          onChange={(value) => onChange({ ...selection, players: Number(value), startAt: "" })} />
      </div>
      <label className="mt-3 flex flex-col gap-1.5 text-[13.5px] text-black/55">
        Start time
        <select
          className="min-h-11 rounded-xl border border-black/10 bg-cream px-3 text-[15px] text-ink"
          value={selectedSlot ? startAt : ""}
          disabled={loading || slots.length === 0}
          onChange={(event) => onChange({ ...selection, startAt: event.target.value })}
        >
          <option value="">{loading ? "Loading available times…" : "Choose a start time"}</option>
          {slots.map((slot) => (
            <option key={slot.start_at} value={slot.start_at} disabled={slot.state !== "available"}>
              {golfTimeRange(slot)}{slot.state !== "available" && ` · ${stateLabels[slot.state] ?? "Unavailable"}`}
            </option>
          ))}
        </select>
      </label>
      {selectedSlot && (
        <p className="mt-2 text-sm text-black/65">
          {date} · {golfTimeRange(selectedSlot)} · {GOLF_PACKAGES[holes].durationMinutes} minutes · {holes} holes · {players} players
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </>
  );
}
