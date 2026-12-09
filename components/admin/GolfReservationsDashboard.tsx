"use client";

import { useState } from "react";
import { GolfDashboardBookingEdit } from "@/components/admin/GolfDashboardBookingEdit";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import {
  GOLF_BOOKING_STATUSES,
  type GolfDashboardBooking,
  type GolfDashboardBookingStatus,
} from "@/lib/golf-dashboard";
import { formatTime } from "@/lib/utils";

const statusColors: Record<GolfDashboardBookingStatus, string> = {
  completed: "bg-[#5d6974]",
  "on-course": "bg-[#9e512c]",
  confirmed: "bg-[#3e735e]",
};

export function GolfReservationsDashboard({
  today,
  initialBookings,
}: {
  today: string;
  initialBookings: GolfDashboardBooking[];
}) {
  const [bookings, setBookings] = useState(initialBookings);
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<{
    type: "edit" | "delete";
    booking: GolfDashboardBooking;
  } | null>(null);

  const dayBookings = bookings.filter((booking) => booking.date === date);
  const todayCount = bookings.filter((booking) => booking.date === today).length;
  const golfers = dayBookings.reduce((total, booking) => total + booking.players, 0);
  const term = search.trim().toLowerCase();
  const matches = dayBookings.filter(
    ({ memberName, memberEmail }) =>
      memberName.toLowerCase().includes(term) || memberEmail.toLowerCase().includes(term)
  );

  function saveBooking(updated: GolfDashboardBooking) {
    setBookings((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    setAction(null);
  }

  function deleteBooking(id: string) {
    setBookings((rows) => rows.filter((row) => row.id !== id));
    setAction(null);
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b-4 border-white bg-[#f6f6f6] px-5 py-5 sm:px-8">
        <div className="flex-[1_1_210px]">
          <h1 className="text-xl font-semibold">Golf Reservations</h1>
          <p className="text-sm text-ink/75">Manage simulator bay bookings</p>
        </div>
        <p className="flex flex-[1.5_1_260px] flex-wrap items-center gap-x-2.5 gap-y-1 rounded-2xl bg-[#18191f] px-4 py-2.5 text-sm text-white">
          <span className="h-2.5 w-2.5 rounded-full bg-[#bba970]" aria-hidden />
          Bookings today
          <strong className="font-semibold text-[#d5bf7b]">{todayCount} booked</strong>
        </p>
      </header>

      <div className="flex-1 bg-[linear-gradient(152deg,transparent_64%,#e4ebee_64%,#eff2f4_88%),linear-gradient(28deg,#a6bac4_0%,#eef2f4_20%,#fff_20%,#fff_51%,#e3ebef_51%,#a2b6c1_100%)] px-3 py-6 sm:px-5">
        <dl className="mb-5 grid gap-3 px-1 sm:grid-cols-2 sm:gap-x-8 lg:gap-x-16">
          <div className="flex min-h-[90px] items-center justify-center gap-4 rounded-lg bg-[#7395a7] px-4 py-3">
            <dt className="flex items-center gap-4 text-sm leading-tight">
              <span>
                Reservations
                <strong className="mt-1 block font-semibold">Scheduled</strong>
              </span>
              <span className="text-lg brightness-0 invert" aria-hidden>👥</span>
            </dt>
            <dd className="order-first text-5xl font-semibold tabular-nums text-white">{dayBookings.length}</dd>
          </div>
          <div className="flex min-h-[90px] items-center justify-center gap-4 rounded-lg bg-[#a89256] px-4 py-3">
            <dt className="flex items-center gap-4 text-sm leading-tight">
              <span>
                Golfers
                <strong className="mt-1 block font-semibold">Across bookings</strong>
              </span>
              <span className="text-lg brightness-0 invert" aria-hidden>👤</span>
            </dt>
            <dd className="order-first text-5xl font-semibold tabular-nums text-white">{golfers}</dd>
          </div>
        </dl>

        <section aria-labelledby="golf-reservations" className="rounded-card bg-[#f0f0f0] p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <h2 id="golf-reservations" className="text-2xl font-semibold">Reservations</h2>
            <input
              type="date"
              aria-label="Reservation date"
              value={date}
              onChange={(event) => setDate(event.target.value || today)}
              className="min-h-11 rounded-lg bg-[#18191f] px-3 text-sm text-white [color-scheme:dark]"
            />
            <label className="flex min-w-0 flex-[1_1_250px] overflow-hidden rounded-lg bg-[#18191f] text-white focus-within:ring-2 focus-within:ring-blue focus-within:ring-offset-1">
              <span className="grid w-12 shrink-0 place-items-center bg-[#7395a7]" aria-hidden>
                <span className="relative mr-1 h-4 w-4 rounded-full border-2 border-white after:absolute after:-bottom-1.5 after:-right-1 after:h-2 after:w-0.5 after:-rotate-45 after:rounded-full after:bg-white after:content-['']" />
              </span>
              <input
                type="search"
                aria-label="Search reservations"
                placeholder="Search by member name or e-mail…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="min-h-11 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-white/65"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-sm">
            <p>{date === today ? "Showing today’s scheduled bookings." : "Showing bookings for the selected date."}</p>
            <p className="text-ink/70">Sample data · Changes reset when you reload.</p>
          </div>

          <div className="mt-2 overflow-x-auto rounded-md focus-visible:outline focus-visible:outline-blue" role="region" aria-label="Reservation list" tabIndex={0}>
            <table className="w-full min-w-[640px] table-fixed text-left text-sm">
              <thead>
                <tr className="text-ink/85">
                  <th scope="col" className="w-[27%] px-2 py-2.5 font-medium">Member</th>
                  <th scope="col" className="w-[22%] px-2 py-2.5 font-medium">Time booked</th>
                  <th scope="col" className="w-[17%] px-2 py-2.5 font-medium">Players</th>
                  <th scope="col" className="w-[17%] px-2 py-2.5 font-medium">Status</th>
                  <th scope="col" className="w-[17%] px-2 py-2.5 text-center font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((booking) => (
                  <tr key={booking.id} className="border-b border-black/10">
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/65 text-xs" aria-hidden>
                          {booking.memberName.split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{booking.memberName}</span>
                          <span className="block break-all text-xs text-ink/70">{booking.memberEmail}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      {formatTime(booking.startTime)} – {formatTime(booking.endTime)}
                      <span className="block text-xs text-ink/70">{booking.holes} holes</span>
                    </td>
                    <td className="px-2 py-2.5">
                      {booking.players} {booking.players === 1 ? "player" : "players"}
                      <span className="block text-xs text-ink/70">Bay {booking.bay}</span>
                    </td>
                    <td className="px-2 py-2.5">
                      <span className={`inline-block whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs text-white ${statusColors[booking.status]}`}>
                        {GOLF_BOOKING_STATUSES.find(({ value }) => value === booking.status)?.label}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          aria-label={`Edit reservation for ${booking.memberName}`}
                          title="Edit reservation"
                          className="grid h-11 w-11 place-items-center rounded-lg text-xl hover:bg-black/5"
                          onClick={() => setAction({ type: "edit", booking })}
                        >
                          <span aria-hidden>✎</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete reservation for ${booking.memberName}`}
                          title="Delete reservation"
                          className="grid h-11 w-11 place-items-center rounded-lg text-xl hover:bg-black/5"
                          onClick={() => setAction({ type: "delete", booking })}
                        >
                          <span className="brightness-0" aria-hidden>🗑</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {matches.length === 0 && (
            <p role="status" className="py-10 text-center text-sm text-ink/70">
              {dayBookings.length === 0 ? "No reservations for this date." : "No reservations match your search."}
            </p>
          )}
        </section>
      </div>

      {action?.type === "edit" && (
        <GolfDashboardBookingEdit
          key={action.booking.id}
          booking={action.booking}
          onClose={() => setAction(null)}
          onSave={saveBooking}
        />
      )}
      {action?.type === "delete" && (
        <Modal
          open
          title="Delete reservation"
          subtitle={`Remove the sample reservation for ${action.booking.memberName}?`}
          onClose={() => setAction(null)}
        >
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setAction(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => deleteBooking(action.booking.id)}>Delete reservation</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
