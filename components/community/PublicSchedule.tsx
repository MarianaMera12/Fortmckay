"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ReserveModal } from "@/components/community/ReserveModal";
import { Button } from "@/components/ui/Button";
import { listWeekClasses } from "@/lib/queries/classes";
import type { ClassKind, ClassWithCount } from "@/lib/types";
import {
  DAY_NAMES,
  MONTHS,
  addDays,
  formatTime,
  startOfWeek,
  toISODate,
  weekLabel,
} from "@/lib/utils";

export function PublicSchedule({
  kind = "gym",
  reloadKey = 0,
}: {
  kind?: ClassKind;
  /** Bump to make the schedule refetch (e.g. after a booking was changed elsewhere). */
  reloadKey?: number;
}) {
  const isGolf = kind === "golf";
  const [offset, setOffset] = useState(0);
  const [classes, setClasses] = useState<ClassWithCount[]>([]);
  const [selected, setSelected] = useState<ClassWithCount | null>(null);

  const weekStart = useMemo(
    () => addDays(startOfWeek(new Date()), offset * 7),
    [offset]
  );

  const load = useCallback(() => {
    listWeekClasses(weekStart, kind).then(setClasses).catch(() => setClasses([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart, kind, reloadKey]);

  useEffect(load, [load]);

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const key = toISODate(date);
    return {
      key,
      label: DAY_NAMES[date.getDay()],
      dateLabel: `${MONTHS[date.getMonth()]} ${date.getDate()}`,
      items: classes.filter((c) => c.date === key),
    };
  });

  return (
    <>
      <div className="my-6 flex items-center gap-3.5">
        <Button
          variant="ghost"
          disabled={offset <= 0}
          onClick={() => setOffset((o) => Math.max(0, o - 1))}
          aria-label="Previous week"
        >
          ‹
        </Button>
        <span className="text-[15.5px]">{weekLabel(weekStart)}</span>
        <Button variant="ghost" onClick={() => setOffset((o) => o + 1)} aria-label="Next week">
          ›
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {days.map((d) => (
          <section
            key={d.key}
            className="rounded-card border border-black/5 bg-white p-4"
          >
            <h2 className="flex items-baseline justify-between border-b border-black/5 pb-3">
              <span className="text-base text-gold">{d.label}</span>
              <span className="text-sm text-black/45">{d.dateLabel}</span>
            </h2>
            <ul className="mt-3.5 flex flex-col gap-3">
              {d.items.map((c) => {
                const full = c.reserved >= c.capacity;
                const past = new Date(`${c.date}T${c.start_time}`) < new Date();
                return (
                  <li key={c.id} className="rounded-xl border border-black/5 p-3.5">
                    <p className="text-base font-medium">{c.name}</p>
                    <p className="mt-0.5 text-[13.5px] text-black/50">
                      {formatTime(c.start_time)} – {formatTime(c.end_time)}
                      {!isGolf && ` · ${c.instructor}`}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2.5">
                      <span className={`text-[13px] ${past ? "text-black/40" : full ? "text-danger" : "text-ok"}`}>
                        {past
                          ? isGolf ? "Session ended" : "Class ended"
                          : full
                          ? isGolf
                            ? `Session full · ${c.reserved}/${c.capacity} players`
                            : `Class full · ${c.reserved}/${c.capacity}`
                          : isGolf
                          ? `${c.reserved}/${c.capacity} players · ${c.capacity - c.reserved} ${c.capacity - c.reserved === 1 ? "spot" : "spots"} left`
                          : `${c.reserved}/${c.capacity} reserved · ${c.capacity - c.reserved} left`}
                      </span>
                      <Button
                        variant="gold"
                        disabled={full || past}
                        onClick={() => setSelected(c)}
                      >
                        Reserve
                      </Button>
                    </div>
                  </li>
                );
              })}
              {d.items.length === 0 && (
                <li className="py-2 text-[13.5px] text-black/35">
                  {isGolf ? "No sessions available." : "No classes scheduled."}
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>

      <ReserveModal
        gymClass={selected}
        onClose={() => setSelected(null)}
        onBooked={load}
        onReserved={() => {
          setSelected(null);
          load();
        }}
      />
    </>
  );
}
