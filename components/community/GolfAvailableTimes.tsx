import { Clock, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { golfTime, golfTimeRange, type GolfSelection, type GolfSlot } from "@/lib/golf";
import { golfBookingDateLabel, golfPlayerLabel, golfSessionLabel } from "./golfBookingLabels";

const SLOT_LABELS: Record<string, string> = {
  available: "Available",
  reserved: "Reserved",
  insufficient_time: "Insufficient time left",
  unavailable: "Unavailable",
};

const SLOT_STYLES: Record<string, string> = {
  available: "border-black/10 bg-white hover:border-[#52748b] focus-visible:outline-[#52748b]",
  reserved: "border-[#dae6ee] bg-[#e9f1f6] text-[#35536b]",
};

function GolfTimeSlot({ slot, selected, onSelect }: {
  slot: GolfSlot;
  selected: boolean;
  onSelect: () => void;
}) {
  const available = slot.state === "available";
  const start = golfTime.format(new Date(slot.start_at));
  const label = selected ? "Selected" : SLOT_LABELS[slot.state] ?? "Unavailable";
  return (
    <li>
      <button
        type="button"
        disabled={!available}
        aria-pressed={available ? selected : undefined}
        onClick={onSelect}
        className={`grid min-h-[3.5rem] w-full grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 text-left text-sm outline-offset-2 focus-visible:outline disabled:cursor-not-allowed sm:grid-cols-[8.5rem_1fr_auto] sm:px-4 ${selected ? "border-[#1d3858] bg-[#edf4f8] text-[#1d3858]" : SLOT_STYLES[slot.state] ?? "border-black/5 bg-cream/75 text-ink/60"}`}
      >
        <span className="whitespace-nowrap font-semibold">{start}</span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${selected ? "bg-[#1d3858] text-white" : slot.state === "reserved" ? "bg-[#d5e4ee]" : "bg-[#e7edf1] text-[#354f65]"}`}>
            {label}
          </span>
          {(available || slot.state === "reserved") && (
            <span className="whitespace-nowrap text-xs text-ink/65">{golfTimeRange(slot)}</span>
          )}
        </span>
        {available && !selected && (
          <span className="col-start-2 inline-flex items-center gap-1.5 justify-self-start rounded-lg bg-[#52748b] px-3 py-1.5 text-xs font-medium text-white sm:col-start-auto sm:justify-self-end">
            <Clock size={14} aria-hidden />
            Select time
          </span>
        )}
      </button>
    </li>
  );
}

export function GolfAvailableTimes({ selection, slots, error, loading, onSelect, onRetry }: {
  selection: GolfSelection;
  slots?: GolfSlot[];
  error?: string;
  loading: boolean;
  onSelect: (startAt: string) => void;
  onRetry: () => void;
}) {
  const available = slots?.filter((slot) => slot.state === "available").length;
  return (
    <Card className="p-4 sm:p-6">
      <section aria-labelledby="golf-times-title" aria-busy={loading}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="golf-times-title" className="text-lg font-semibold sm:text-xl">
            {golfBookingDateLabel(selection.date)}
          </h2>
          {available !== undefined && !error && (
            <p className="rounded-full bg-[#e9f1f6] px-3 py-1 text-xs font-semibold text-[#1d3858]" aria-live="polite">
              {available} {available === 1 ? "start time" : "start times"} available
            </p>
          )}
        </div>
        <p className="mt-1 text-sm text-ink/65">
          {golfSessionLabel(selection.holes)} · {golfPlayerLabel(selection.players)} · Edmonton time
        </p>
        {loading && <p role="status" className="mt-4 text-sm text-ink/70">Loading start times…</p>}
        {error && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-danger">{error}</p>
            <Button type="button" variant="ghost" onClick={onRetry}><RotateCw size={16} aria-hidden />Try again</Button>
          </div>
        )}
        {!error && available === 0 && (
          <p role="status" className="mt-4 text-sm text-ink/70">
            No start times are available for this selection. Choose another date or round format.
          </p>
        )}
        {!!slots?.length && (
          <div className="mt-4 overflow-y-auto sm:max-h-[28rem] border-t border-black/10 pt-4"
            role="region" aria-label="Available times" tabIndex={0}>
            <ul className="flex flex-col gap-2">
              {slots.map((slot) => (
                <GolfTimeSlot key={slot.start_at} slot={slot}
                  selected={slot.state === "available" && selection.startAt === slot.start_at}
                  onSelect={() => onSelect(slot.start_at)} />
              ))}
            </ul>
          </div>
        )}
      </section>
    </Card>
  );
}
