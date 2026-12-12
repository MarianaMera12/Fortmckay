"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { golfBookingDateLabel } from "./golfBookingLabels";

const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "long", year: "numeric", timeZone: "UTC",
});
const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function GolfBookingCalendar({ today, selected, onSelect, closed }: {
  today: string;
  selected: string;
  onSelect: (date: string) => void;
  closed: boolean;
}) {
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const first = new Date(`${month}-01T00:00:00Z`);
  const year = first.getUTCFullYear();
  const monthIndex = first.getUTCMonth();
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;

  function navigate(direction: number) {
    const next = new Date(Date.UTC(year, monthIndex + direction, 1)).toISOString().slice(0, 7);
    if (next >= currentMonth) setMonth(next);
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="sr-only">Choose a date</h2>
      <div className="mb-4 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-1 sm:gap-4">
          <Button variant="ghost" type="button" aria-label="Previous month" disabled={month === currentMonth}
            className="w-11 !px-0" onClick={() => navigate(-1)}><ChevronLeft size={18} aria-hidden /></Button>
          <p className="min-w-[6.5rem] text-center text-sm font-semibold sm:min-w-[9rem] sm:text-base" aria-live="polite">
            {monthLabel.format(first)}
          </p>
          <Button variant="ghost" type="button" aria-label="Next month"
            className="w-11 !px-0" onClick={() => navigate(1)}><ChevronRight size={18} aria-hidden /></Button>
        </div>
        <Button variant="ghost" type="button" aria-label="Today" className="min-w-11 px-3 text-sm" onClick={() => {
          setMonth(currentMonth);
          if (!closed) onSelect(today);
        }}>
          <CalendarDays size={18} aria-hidden />
          <span className="hidden sm:inline">Today</span>
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="Reservation calendar">
        {dayLabels.map((day) => (
          <span key={day} className="py-1 text-center text-xs font-medium text-ink/65 sm:text-sm">{day}</span>
        ))}
        {Array.from({ length: offset }, (_, index) => <span aria-hidden key={`empty-${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const date = `${month}-${String(day).padStart(2, "0")}`;
          const isToday = date === today;
          const active = date === selected;
          return (
            <button
              key={date}
              type="button"
              aria-label={golfBookingDateLabel(date)}
              aria-current={isToday ? "date" : undefined}
              aria-pressed={active}
              disabled={date < today || closed}
              className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border text-sm font-medium outline-offset-2 focus-visible:outline focus-visible:outline-[#1d3858] disabled:cursor-not-allowed disabled:bg-cream/60 disabled:text-ink/35 sm:min-h-12 sm:text-base ${active && !closed ? "border-[#1d3858] bg-[#1d3858] text-white" : "border-black/10 bg-white text-[#1d3858] enabled:hover:bg-[#e9f1f6]"}`}
              onClick={() => onSelect(date)}
            >
              {day}
              {isToday && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
