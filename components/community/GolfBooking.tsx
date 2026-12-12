"use client";

import { CalendarCheck, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { GolfAvailableTimes } from "@/components/community/GolfAvailableTimes";
import { GolfBookingCalendar } from "@/components/community/GolfBookingCalendar";
import { GolfBookingConfiguration } from "@/components/community/GolfBookingConfiguration";
import { GolfBookingConfirmation, GolfBookingDetails } from "@/components/community/GolfBookingConfirmation";
import { EMPTY_GOLF_CONTACT, golfSelection, golfTimeRange, type GolfSelection, type GolfSlot } from "@/lib/golf";
import { useGolfAvailability } from "@/lib/hooks/useGolfAvailability";
import {
  golfError,
  listGolfResources,
} from "@/lib/queries/golf";

import {
  createPublicGolfReservationAction,
} from "@/lib/actions/golf";

interface Confirmation {
  id: string;
  name: string;
  selection: GolfSelection;
  slot: GolfSlot;
}

const TIME_TAKEN = "This time slot is no longer available. Please select another time.";

function openingHours(slots?: GolfSlot[]) {
  if (!slots || slots.length < 2) return null;
  const [first, second] = slots;
  const last = slots[slots.length - 1];
  // The RPC returns the grid from opening through the last increment before closing.
  const step = Date.parse(second.start_at) - Date.parse(first.start_at);
  const end_at = new Date(Date.parse(last.start_at) + step).toISOString();
  return golfTimeRange({ start_at: first.start_at, end_at });
}

export function GolfBooking({ today }: { today: string }) {
  const [resources, setResources] = useState<Awaited<ReturnType<typeof listGolfResources>>>();
  const [resourceError, setResourceError] = useState("");
  const [resourceRevision, setResourceRevision] = useState(0);
  const [selection, setSelection] = useState(() => golfSelection(today));
  const [contact, setContact] = useState(EMPTY_GOLF_CONTACT);
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const { slots, error, loading } = useGolfAvailability(selection, revision);
  const chosen = slots?.find((slot) => slot.start_at === selection.startAt && slot.state === "available");
  const startAt = selection.startAt;
  const hours = openingHours(slots);

  useEffect(() => {
    let active = true;
    listGolfResources().then((rows) => {
      if (!active) return;
      setResources(rows);
      setSelection((current) => {
        const bay = rows.find(({ id }) => id === current.resourceId) ?? rows[0];
        const resourceId = bay?.id ?? "";
        const players = Math.min(current.players, bay?.capacity ?? current.players);
        return { ...current, resourceId, players, startAt: resourceId === current.resourceId ? current.startAt : "" };
      });
    }).catch((failure) => {
      if (active) setResourceError(golfError(failure, "Could not load golf simulator bays. Please try again."));
    });
    return () => { active = false; };
  }, [resourceRevision]);

  useEffect(() => {
    if (startAt && slots && !chosen) {
      setSelection((current) => current.startAt === startAt ? { ...current, startAt: "" } : current);
    }
  }, [startAt, slots, chosen]);

  function changeSelection(change: Partial<GolfSelection>) {
    setSelection((current) => ({ ...current, ...change }));
    setRevision((value) => value + 1);
    setNotice("");
  }

  function refreshResources() {
    setResourceError("");
    setResourceRevision((value) => value + 1);
    setRevision((value) => value + 1);
  }

  function invalidateSelection(message: string) {
    setOpen(false);
    changeSelection({ startAt: "" });
    setNotice(message);
  }

 async function reserve() {
  if (submitting.current || !chosen) return;

  submitting.current = true;
  setBusy(true);
  setFormError("");

  try {
    const result = await createPublicGolfReservationAction(
      selection,
      contact
    );

    if (!result.ok) {
      if (result.conflict) {
        invalidateSelection(result.message);
        refreshResources();
      } else {
        setFormError(result.message);
      }

      return;
    }

    setConfirmation({
      id: result.id,
      selection,
      slot: result.slot,
      name: `${contact.first_name.trim()} ${contact.last_name.trim()}`,
    });

    if (!result.emailSent) {
      console.warn(
        "Reservation confirmed, but confirmation email failed."
      );
    }

    setContact(EMPTY_GOLF_CONTACT);
    setOpen(false);
    changeSelection({ startAt: "" });

  } catch (failure) {
    setFormError(
      golfError(
        failure,
        "Could not verify the reservation result. Please contact reception before trying again."
      )
    );
  } finally {
    submitting.current = false;
    setBusy(false);
  }
}
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Golf Simulator Booking</h1>
          <p className="mt-1 text-sm text-ink/70 sm:text-base">
            Choose a day, select a round format, and reserve a simulator bay.
          </p>
        </div>
        {hours && (
          <p className="flex items-center gap-2 rounded-full border border-black/5 bg-white px-3 py-1.5 text-sm text-[#1d3858]">
            <span aria-hidden className="h-2 w-2 rounded-full bg-[#52748b]" />
            Opening hours <strong>{hours}</strong>
          </p>
        )}
      </div>
      <GolfBookingCalendar today={today} selected={selection.date} closed={resources?.length === 0}
        onSelect={(date) => { if (date !== selection.date) changeSelection({ date, startAt: "" }); }} />
      {resourceError && (
        <Card className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-danger">{resourceError}</p>
          <Button type="button" variant="ghost" onClick={refreshResources}><RotateCw size={16} aria-hidden />Try again</Button>
        </Card>
      )}
      {!resources && !resourceError && <p role="status" className="text-sm text-ink/70">Loading simulator bays…</p>}
      {resources?.length === 0 && (
        <Card><p role="status" className="text-sm">No simulator bays are available at this time.</p></Card>
      )}
      {!!resources?.length && (
        <>
          <GolfBookingConfiguration resources={resources} selection={selection} onChange={changeSelection} />
          <GolfAvailableTimes selection={selection} slots={slots} error={error} loading={loading}
            onSelect={(startAt) => {
              setSelection((current) => ({ ...current, startAt }));
              setNotice("");
              setConfirmation(undefined);
            }}
            onRetry={refreshResources} />
          <Card className="sm:p-6">
            {confirmation ? (
              <section aria-label="Reservation confirmation" role="status">
                <h2 className="mb-1 text-lg font-semibold text-[#1d3858]">Reservation confirmed!</h2>
                <p className="mb-3 text-sm text-ink/75">Booked for {confirmation.name}.</p>
                <GolfBookingDetails selection={confirmation.selection} slot={confirmation.slot} />
                <p className="mt-2 break-all text-xs text-ink/65">Reference {confirmation.id}</p>
              </section>
            ) : (
              <section aria-labelledby="golf-summary-title">
                <h2 id="golf-summary-title" className="mb-2 text-lg font-semibold">Reservation summary</h2>
                {notice && <p role="alert" className="mb-3 text-sm text-danger">{notice}</p>}
                <div className="flex flex-wrap items-end justify-between gap-4">
                  {chosen
                    ? <GolfBookingDetails selection={selection} slot={chosen} />
                    : <p className="text-sm text-ink/65">Select an available start time to continue.</p>}
                  <Button type="button" variant="navy" className="w-full sm:w-auto" disabled={!chosen || loading}
                    onClick={() => { setFormError(""); setOpen(true); }}>
                    <CalendarCheck size={18} aria-hidden />
                    Book Reservation
                  </Button>
                </div>
              </section>
            )}
          </Card>
        </>
      )}
      {open && chosen && (
        <GolfBookingConfirmation selection={selection} slot={chosen} contact={contact} busy={busy}
          error={formError} onContact={setContact} onClose={() => setOpen(false)} onConfirm={() => void reserve()} />
      )}
    </div>
  );
}
