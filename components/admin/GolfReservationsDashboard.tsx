"use client";

import { useEffect, useState } from "react";
import { SkeletonBlock, TableSkeleton } from "@/components/admin/AdminSkeleton";
import { Pencil, RefreshCw } from "lucide-react";
import { GolfMemberHistory } from "@/components/admin/GolfMemberDirectory";
import { GolfReservationEditor } from "@/components/admin/GolfReservationEditor";
import { RowAction } from "@/components/admin/RowAction";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  GOLF_STATUS_LABELS, GOLF_STATUS_TRANSITIONS, golfTimeRange,
  type GolfReservation, type GolfResource, type GolfStatus,
} from "@/lib/golf";
import { golfError, listAdminGolfResources, listGolfReservations, setGolfReservationStatus } from "@/lib/queries/golf";

const statusColors: Record<GolfStatus, string> = {
  confirmed: "bg-[#3e735e]",
  in_progress: "bg-[#9e512c]",
  completed: "bg-[#5d6974]",
  cancelled: "bg-[#8a4242]",
  no_show: "bg-[#59536b]",
};

function ReservationStatusDialog({ booking, onClose, onSave }: {
  booking: GolfReservation;
  onClose: () => void;
  onSave: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [next, setNext] = useState<GolfStatus>();
  const validStatuses = GOLF_STATUS_TRANSITIONS[booking.status];

  async function save(status: GolfStatus) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await setGolfReservationStatus(booking, status);
      onSave();
    } catch (failure) {
      setError(golfError(failure, "Could not update this reservation."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Update reservation status" subtitle={booking.name}
      onClose={() => { if (!busy) onClose(); }}>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {next ? (
        <>
          <p className="text-sm">
            {next === "cancelled" ? "Cancel this reservation and release the time?" : `Set this reservation to ${GOLF_STATUS_LABELS[next]}?`}
          </p>
          <div className="mt-4 flex justify-end gap-3">
            <Button variant="ghost" disabled={busy} onClick={() => setNext(undefined)}>Back</Button>
            <Button variant={next === "cancelled" ? "danger" : "blue"} disabled={busy} onClick={() => void save(next)}>
              {busy ? "Saving…" : "Confirm change"}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          {validStatuses.map((status) => (
            <Button key={status} variant={status === "cancelled" ? "danger" : "ghost"} onClick={() => setNext(status)}>
              {status === "cancelled" ? "Cancel reservation" : GOLF_STATUS_LABELS[status]}
            </Button>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function GolfReservationsDashboard({ today, showSummary = true }: { today: string; showSummary?: boolean }) {
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [resource, setResource] = useState("");
  const [resources, setResources] = useState<GolfResource[]>([]);
  const [resourceError, setResourceError] = useState("");
  const [result, setResult] = useState<{ date: string; rows: GolfReservation[]; today: GolfReservation[] }>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<{ booking?: GolfReservation }>();
  const [statusBooking, setStatusBooking] = useState<GolfReservation>();
  const [historyId, setHistoryId] = useState("");

  useEffect(() => {
    let active = true;
    listAdminGolfResources().then((rows) => { if (active) setResources(rows); })
      .catch((failure) => { if (active) setResourceError(golfError(failure, "Could not load simulator bays.")); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setError("");
    setResult(undefined);
    const current = listGolfReservations(date);
    const todayRows = date === today ? current : listGolfReservations(today);
    Promise.all([current, todayRows])
      .then(([rows, todayBookings]) => { if (active) setResult({ date, rows, today: todayBookings }); })
      .catch((failure) => { if (active) setError(golfError(failure, "Could not load Golf reservations.")); });
    return () => { active = false; };
  }, [date, today, revision]);

  const currentResult = result?.date === date ? result : undefined;
  const loading = !currentResult && !error;
  const rows = currentResult?.rows ?? [];
  const scheduled = rows.filter(({ status }) => status !== "cancelled" && status !== "no_show");
  const activeToday = currentResult?.today.filter(({ status }) => status === "confirmed" || status === "in_progress").length;
  const confirmed = rows.filter(({ status }) => status === "confirmed").length;
  const golfers = scheduled.reduce((sum, { players_count }) => sum + players_count, 0);
  const term = search.trim().toLowerCase();
  const matches = rows.filter((booking) =>
    (!status || booking.status === status) && (!resource || booking.resource_id === resource) &&
    (booking.name.toLowerCase().includes(term) || booking.email.toLowerCase().includes(term))
  );

  function reload() {
    setRevision((value) => value + 1);
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 border-b-4 border-white bg-[#f6f6f6] px-5 py-5 sm:px-8">
        <div className="flex-1">
          <h1 className="text-xl font-semibold">Golf Reservations</h1>
          <p className="text-sm text-ink/75">Manage simulator bay bookings</p>
        </div>
        {showSummary && (
          <p className="flex items-center gap-2.5 rounded-2xl bg-[#18191f] px-4 py-2.5 text-sm text-white">
            <span className="h-2.5 w-2.5 rounded-full bg-blue" aria-hidden />
            Active bookings today {loading ? (
              <span aria-hidden="true" className="h-4 w-6 rounded bg-white/20 motion-safe:animate-pulse" />
            ) : <strong className="font-semibold text-blue">{activeToday ?? "—"}</strong>}
          </p>
        )}
      </header>
      <div className="flex-1 bg-[linear-gradient(152deg,transparent_64%,#e4ebee_64%,#eff2f4_88%),linear-gradient(28deg,#a6bac4_0%,#eef2f4_20%,#fff_20%,#fff_51%,#e3ebef_51%,#a2b6c1_100%)] px-3 py-6 sm:px-5">
        {showSummary && (
          <dl className="mb-5 grid gap-3 px-1 sm:grid-cols-2 sm:gap-x-8 lg:gap-x-16">
            <div className="flex min-h-[90px] items-center justify-center gap-4 rounded-lg bg-white px-4 py-3">
              <dt className="text-sm">Scheduled reservations<br /><strong>{currentResult ? `${confirmed} confirmed` : "—"}</strong></dt>
              <dd className="order-first text-5xl font-semibold tabular-nums text-ink">
                {loading ? <div aria-hidden="true" className="motion-safe:animate-pulse"><SkeletonBlock className="h-11 w-14" /></div>
                  : currentResult ? scheduled.length : "—"}
              </dd>
            </div>
            <div className="flex min-h-[90px] items-center justify-center gap-4 rounded-lg bg-white px-4 py-3">
              <dt className="text-sm">Golfers<br /><strong>Across bookings</strong></dt>
              <dd className="order-first text-5xl font-semibold tabular-nums text-ink">
                {loading ? <div aria-hidden="true" className="motion-safe:animate-pulse"><SkeletonBlock className="h-11 w-14" /></div>
                  : currentResult ? golfers : "—"}
              </dd>
            </div>
          </dl>
        )}
        <section aria-labelledby="golf-reservations" className="rounded-card bg-[#f0f0f0] p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="golf-reservations" className="mr-2 text-2xl font-semibold">Reservations</h2>
            <input type="date" aria-label="Reservation date" value={date}
              className="min-h-11 rounded-lg bg-[#18191f] px-3 text-sm text-white [color-scheme:dark]"
              onChange={(event) => setDate(event.target.value || today)} />
            <SearchInput value={search} onChange={setSearch} placeholder="Search by member name or email…" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <label>
              <span className="mr-2">Status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-10 rounded-lg border border-black/10 bg-white px-2">
                <option value="">All statuses</option>
                {Object.entries(GOLF_STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label>
              <span className="mr-2">Bay</span>
              <select value={resource} onChange={(event) => setResource(event.target.value)} className="min-h-10 rounded-lg border border-black/10 bg-white px-2">
                <option value="">All bays</option>
                {resources.map((bay) => <option key={bay.id} value={bay.id}>{bay.name}</option>)}
              </select>
            </label>
          </div>
          {(error || resourceError) && <p role="alert" className="mt-3 text-sm text-danger">{error || resourceError}</p>}
          {loading && <TableSkeleton label="Loading Golf reservations…" columns={5} className="mt-4" />}
          {currentResult && matches.length === 0 && (
            <p role="status" className="py-8 text-center text-sm text-ink/70">
              {rows.length ? "No reservations match the filters." : "No reservations for this date."}
            </p>
          )}
          {matches.length > 0 && (
            <div className="mt-3 overflow-x-auto" role="region" aria-label="Reservation list" tabIndex={0}>
              <table className="w-full min-w-[42rem] text-left text-sm">
                <thead><tr className="text-ink/85">
                  {["Member", "Time booked", "Players", "Status", "Actions"].map((label) => (
                    <th key={label} scope="col" className="px-2 py-2.5 font-medium">{label}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {matches.map((booking) => (
                    <tr key={booking.id} className="border-b border-black/10">
                      <td className="px-2 py-3">
                        <button className="font-medium underline" onClick={() => setHistoryId(booking.golf_member_id)}>{booking.name}</button>
                        <span className="block text-xs text-ink/70">{booking.email}</span>
                      </td>
                      <td className="px-2 py-3">
                        {golfTimeRange(booking)}
                        <span className="block text-xs text-ink/70">{booking.holes_count} holes</span>
                      </td>
                      <td className="px-2 py-3">
                        {booking.players_count} {booking.players_count === 1 ? "player" : "players"}
                        <span className="block text-xs text-ink/70">{resources.find(({ id }) => id === booking.resource_id)?.name ?? "—"}</span>
                      </td>
                      <td className="px-2 py-3">
                        <span className={`inline-block whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs text-white ${statusColors[booking.status]}`}>
                          {GOLF_STATUS_LABELS[booking.status]}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex flex-wrap gap-2">
                          {booking.status === "confirmed" && (
                            <RowAction
                              aria-label={`Edit reservation for ${booking.name}`} onClick={() => setEditor({ booking })}>
                              <Pencil size={16} aria-hidden />
                              Edit
                            </RowAction>
                          )}
                          {GOLF_STATUS_TRANSITIONS[booking.status].length > 0 && (
                            <RowAction variant="secondary"
                              aria-label={`Change status for ${booking.name}`} onClick={() => setStatusBooking(booking)}>
                              <RefreshCw size={16} aria-hidden />
                              Status
                            </RowAction>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      {editor?.booking && <GolfReservationEditor booking={editor.booking} date={date} resources={resources}
        onClose={() => setEditor(undefined)} onSave={(nextDate) => { setEditor(undefined); setDate(nextDate); reload(); }} />}
      {statusBooking && <ReservationStatusDialog booking={statusBooking} onClose={() => setStatusBooking(undefined)}
        onSave={() => { setStatusBooking(undefined); reload(); }} />}
      {historyId && <GolfMemberHistory id={historyId} onClose={() => setHistoryId("")} />}
    </>
  );
}
