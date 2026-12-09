"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { GolfSlotModal } from "@/components/admin/GolfSlotModal";
import { ReservationsModal } from "@/components/admin/ReservationsModal";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { deleteClass, listWeekClasses } from "@/lib/queries/classes";
import type { ClassWithCount } from "@/lib/types";
import {
  DAY_NAMES,
  addDays,
  formatTime,
  startOfWeek,
  toISODate,
  weekLabel,
} from "@/lib/utils";

export default function GolfReservationsPage() {
  const [offset, setOffset] = useState(0);
  const [slots, setSlots] = useState<ClassWithCount[]>([]);
  const [editing, setEditing] = useState<ClassWithCount | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewing, setViewing] = useState<ClassWithCount | null>(null);
  const [error, setError] = useState("");

  const weekStart = useMemo(
    () => addDays(startOfWeek(new Date()), offset * 7),
    [offset]
  );

  const load = useCallback(() => {
    setError("");
    listWeekClasses(weekStart, "golf")
      .then((rows) => {
        setSlots(rows);
        setViewing((current) =>
          current ? rows.find((s) => s.id === current.id) ?? current : null
        );
      })
      .catch(() => {
        setSlots([]);
        setError("Could not load golf sessions. Please try again.");
      });
  }, [weekStart]);

  useEffect(load, [load]);

  async function remove(s: ClassWithCount) {
    const warn = s.reserved > 0
      ? ` ${s.reserved} reserved ${s.reserved === 1 ? "player" : "players"} will lose their booking — contact them first.`
      : "";
    if (!confirm(`Delete the ${s.name} session on ${s.date} at ${formatTime(s.start_time)}?${warn}`)) return;
    try {
      await deleteClass(s.id);
      load();
    } catch {
      setError("Could not delete this session. Please try again.");
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const key = toISODate(date);
    return {
      key,
      label: DAY_NAMES[date.getDay()],
      num: date.getDate(),
      items: slots.filter((s) => s.date === key),
    };
  });

  return (
    <>
      <PageHeader
        title="Reservations"
        subtitle="Create golf sessions and manage bookings."
        showGymOccupancy={false}
      />

      <div className="flex flex-col gap-5 px-8 py-6">
        <div className="flex flex-wrap items-center gap-3.5">
          <Button variant="ghost" onClick={() => setOffset((o) => o - 1)}>
            ‹
          </Button>
          <span className="text-[15.5px]">{weekLabel(weekStart)}</span>
          <Button variant="ghost" onClick={() => setOffset((o) => o + 1)}>
            ›
          </Button>
          <Button
            variant="gold"
            className="ml-auto"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            ＋ Add session
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {days.map((d) => (
            <div
              key={d.key}
              className="min-h-[200px] rounded-card border border-black/5 bg-white p-3.5"
            >
              <p className="border-b border-black/5 pb-2.5 text-center">
                <span className="block text-[14.5px] text-gold">{d.label}</span>
                <span className="block text-sm text-black/45">{d.num}</span>
              </p>
              <ul className="mt-3 flex flex-col gap-2.5">
                {d.items.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => setViewing(s)}
                      className="w-full break-words rounded-xl bg-ink p-3 text-left text-white"
                    >
                      <span className="block text-[11px] text-white/60">
                        {formatTime(s.start_time)} – {formatTime(s.end_time)}
                      </span>
                      <span className="block text-[13.5px]">{s.name}</span>
                      <span className="block text-[11px] text-white/45">
                        {s.reserved}/{s.capacity} players
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <Card>
          {error && <p className="mb-4 text-[13.5px] text-danger">{error}</p>}
          <table className="w-full text-left text-[14.5px]">
            <thead>
              <tr className="text-[13px] tracking-widest text-black/45">
                <th className="pb-2.5 font-normal">ROUND</th>
                <th className="pb-2.5 font-normal">DAY</th>
                <th className="pb-2.5 font-normal">TIME</th>
                <th className="pb-2.5 font-normal">PLAYERS</th>
                <th className="pb-2.5 text-right font-normal">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => {
                const full = s.reserved >= s.capacity;
                return (
                  <tr key={s.id} className="border-t border-black/5">
                    <td className="py-3.5">{s.name}</td>
                    <td className="py-3.5">
                      {DAY_NAMES[new Date(`${s.date}T12:00:00`).getDay()]}
                    </td>
                    <td className="py-3.5">
                      {formatTime(s.start_time)} – {formatTime(s.end_time)}
                    </td>
                    <td className={`py-3.5 ${full ? "text-danger" : "text-ok"}`}>
                      {s.reserved} / {s.capacity}
                    </td>
                    <td className="py-3.5 text-right">
                      <span className="inline-flex gap-4">
                        <button onClick={() => setViewing(s)} title="Bookings">
                          ◉
                        </button>
                        <button
                          onClick={() => {
                            setEditing(s);
                            setFormOpen(true);
                          }}
                          title="Edit"
                        >
                          ✎
                        </button>
                        <button
                          onClick={() => void remove(s)}
                          title="Delete"
                          className="text-danger"
                        >
                          ✕
                        </button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {slots.length === 0 && (
            <p className="py-10 text-center text-[14.5px] text-black/40">
              No golf sessions this week yet.
            </p>
          )}
        </Card>
      </div>

      <GolfSlotModal
        open={formOpen}
        slot={editing}
        defaultDate={toISODate(weekStart)}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          load();
        }}
      />
      <ReservationsModal
        gymClass={viewing}
        onClose={() => setViewing(null)}
        onChanged={load}
      />
    </>
  );
}
