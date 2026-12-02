"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";

import { PageHeader } from "@/components/admin/PageHeader";
import { AttendanceChart } from "@/components/admin/AttendanceChart";
import { DashboardSkeleton } from "@/components/admin/DashboardSkeleton";
import { QuickCheckIn } from "@/components/admin/QuickCheckIn";
import { Card, CardTitle } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  checkIn,
  checkOut,
  getOpenSessions,
  listRecentActivity,
} from "@/lib/queries/attendance";
import { listClassesForDate } from "@/lib/queries/classes";
import { getDashboardStats } from "@/lib/queries/stats";
import type {
  AttendanceTimeframe,
  AttendanceWithMember,
  ClassWithCount,
  DashboardStats,
} from "@/lib/types";
import {
  addDays,
  formatTime,
  formatTimestamp,
  MONTHS,
  startOfWeek,
  weekLabel,
} from "@/lib/utils";

function getPeriodStart(date: Date, timeframe: AttendanceTimeframe): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  if (timeframe === "Weekly") return startOfWeek(start);
  if (timeframe === "Monthly") return new Date(start.getFullYear(), start.getMonth(), 1);
  return start;
}

function shiftPeriod(
  date: Date,
  timeframe: AttendanceTimeframe,
  direction: -1 | 1
): Date {
  const periodStart = getPeriodStart(date, timeframe);
  if (timeframe === "Daily") return addDays(periodStart, direction);
  if (timeframe === "Weekly") return addDays(periodStart, direction * 7);

  return new Date(periodStart.getFullYear(), periodStart.getMonth() + direction, 1);
}

function getPeriodLabel(date: Date, timeframe: AttendanceTimeframe): string {
  if (timeframe === "Weekly") return weekLabel(startOfWeek(date));
  if (timeframe === "Monthly") return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [activity, setActivity] = useState<AttendanceWithMember[]>([]);
  const [todayClasses, setTodayClasses] = useState<ClassWithCount[]>([]);
  const [openSessions, setOpenSessions] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [attendanceError, setAttendanceError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [timeframe, setTimeframe] = useState<AttendanceTimeframe>("Daily");
  const [selectedDate, setSelectedDate] = useState(() =>
    getPeriodStart(new Date(), "Daily")
  );

  const load = useCallback(async (signal?: AbortSignal) => {
    const [s, a, c] = await Promise.all([
      getDashboardStats(timeframe, selectedDate),
      listRecentActivity(8),
      listClassesForDate(new Date()),
    ]);
    const memberIds = a
      .map((row) => row.members?.id)
      .filter((id): id is string => Boolean(id));
    const sessions = await getOpenSessions(memberIds);
    if (signal?.aborted) return;
    setStats(s);
    setActivity(a);
    setTodayClasses(c);
    setOpenSessions(sessions);
  }, [timeframe, selectedDate]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false);
    void load(controller.signal).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [load, refreshKey]);

  function refreshDashboard() {
    setRefreshKey((key) => key + 1);
  }

  async function toggleAttendance(memberId: string) {
    setBusyId(memberId);
    setAttendanceError("");
    try {
      const sessionId = openSessions[memberId];
      if (sessionId) await checkOut(sessionId);
      else await checkIn(memberId);
      await load();
    } catch {
      setAttendanceError("Could not update attendance. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const kpis = [
    { label: "Currently inside", value: stats?.occupancy, note: "live occupancy" },
    { label: "Visits today", value: stats?.visitsToday, note: "check-ins recorded" },
    { label: "Visits this week", value: stats?.visitsThisWeek, note: "since Monday" },
    { label: "Visits this month", value: stats?.visitsThisMonth, note: "month to date" },
  ];
  const nextDisabled =
    getPeriodStart(selectedDate, timeframe).getTime() >=
    getPeriodStart(new Date(), timeframe).getTime();

  const header = <PageHeader title="Dashboard" subtitle="Here is today's gym overview." />;
  const errorNotice = loadError && (
    <Card className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-sm text-danger">Could not load the dashboard. Please try again.</p>
      <Button type="button" variant="ghost" onClick={refreshDashboard}>Retry</Button>
    </Card>
  );

  if (!stats) {
    if (!loadError) return <DashboardSkeleton />;
    return (
      <>
        {header}
        <div className="px-8 py-6">{errorNotice}</div>
      </>
    );
  }

  return (
    <>
      {header}

      <div className="flex flex-col gap-5 px-8 py-6">
        {errorNotice}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((k) => (
            <Card key={k.label}>
              <p className="text-[13px] text-black/50">{k.label}</p>
              <p className="mt-1 text-3xl font-medium">{k.value ?? "—"}</p>
              <p className="text-[12.5px] text-black/35">{k.note}</p>
            </Card>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <Card>
            <CardTitle>
              <span className="flex justify-between  gap-2">
                <span className="justify-start flex ">
                Recent check-ins
                </span>
                <span>
                <a href="/admin/checkin" className="text-sm underline text-blue-500 hover:text-blue-700">
                  All check-ins
                </a>
                </span>
              </span>
            </CardTitle>
            {attendanceError && (
              <p className="mb-3 text-[13.5px] text-danger">{attendanceError}</p>
            )}
            <ul className="divide-y divide-black/5">
              {activity.map((row) => {
                const memberId = row.members?.id;
                const inside = Boolean(memberId && openSessions[memberId]);
                return (
                  <li key={row.id} className="flex items-center gap-3 py-3">
                    <span className="h-9 w-9 shrink-0 rounded-full bg-black/5" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px]">
                        {row.members
                          ? `${row.members.first_name} ${row.members.last_name}`
                          : "Member"}
                      </span>
                      <span className="block text-[12.5px] text-black/40">
                        {row.members?.member_id ?? ""}
                      </span>
                    </span>
                    <span className="text-sm text-black/60">
                      {formatTimestamp(row.check_in)}
                    </span>
                    <StatusChip inside={inside} />
                    {inside && memberId && (
                      <Button
                        variant="primary"
                        disabled={busyId === memberId}
                        onClick={() => void toggleAttendance(memberId)}
                      >
                        Check-out
                      </Button>
                    )}
                  </li>
                );
              })}

              {activity.length === 0 && (
                <li className="py-8 text-center text-sm text-black/40">
                  No check-ins yet today.
                </li>
              )}
            </ul>
          </Card>

          <div className="flex flex-col gap-5">
            <Card>
              <CardTitle>Quick check-in</CardTitle>
              <QuickCheckIn onChanged={refreshDashboard} />
            </Card>

            <Card>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-medium">Today&apos;s classes</h2>
                <Link href="/admin/calendar" className="text-[13.5px] text-blue">
                  View schedule
                </Link>
              </div>
              <ul className="flex flex-col gap-3">
                {todayClasses.map((c, i) => (
                  <li
                    key={c.id}
                    className={`rounded-xl p-4 text-white ${i % 2 ? "bg-gold" : "bg-blue"}`}
                  >
                    <p className="text-[13.5px] opacity-90">
                      ◷ {formatTime(c.start_time)} · ◍ {c.instructor}
                    </p>
                    <p className="mt-1.5 flex justify-between text-base font-medium">
                      {c.name}
                      <span className="text-[13px] font-normal">
                        {c.reserved >= c.capacity
                          ? "Full"
                          : `${c.capacity - c.reserved} of ${c.capacity} left`}
                      </span>
                    </p>
                  </li>
                ))}
                {todayClasses.length === 0 && (
                  <li className="text-sm text-black/40">No classes scheduled today.</li>
                )}
              </ul>
            </Card>

            {stats && stats.topClasses.length > 0 && (
              <Card>
                <CardTitle>Most popular classes</CardTitle>
                <ol className="flex flex-col gap-2.5">
                  {stats.topClasses.map((c, i) => (
                    <li key={c.name} className="flex justify-between text-[14.5px]">
                      <span>
                        {i + 1}. {c.name}
                      </span>
                      <span className="text-black/45">{c.reservations} reservations</span>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </div>
        </div>

        <Card>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Attendance activity — {getPeriodLabel(selectedDate, timeframe)}</CardTitle>
            <p id="visit-count">{stats ? `${stats.chartVisitCount} visits` : "— visits"}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                className="px-3 text-sm"
                aria-label="Previous period"
                onClick={() => setSelectedDate((date) => shiftPeriod(date, timeframe, -1))}
              >
                Previous
              </Button>
              <select
                id="timeframe"
                value={timeframe}
                onChange={(e) => {
                  const nextTimeframe = e.target.value as AttendanceTimeframe;
                  setTimeframe(nextTimeframe);
                  setSelectedDate((date) => getPeriodStart(date, nextTimeframe));
                }}
                className="rounded-md border border-gray-300 bg-white py-2 px-4 focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
              </select>
              <Button
                variant="ghost"
                className="px-3 text-sm"
                disabled={nextDisabled}
                aria-label="Next period"
                onClick={() => setSelectedDate((date) => shiftPeriod(date, timeframe, 1))}
              >
                Next
              </Button>
            </div>
          </div>
          <AttendanceChart data={stats?.chartData ?? []} />
        </Card>
      </div>
    </>
  );
}
