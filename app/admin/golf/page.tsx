"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card } from "@/components/ui/Card";
import { listWeekClasses } from "@/lib/queries/classes";
import { startOfWeek, weekLabel } from "@/lib/utils";
import type { ClassWithCount } from "@/lib/types";

export default function GolfDashboardPage() {
  const [week, setWeek] = useState<{
    label: string;
    slots: ClassWithCount[];
  } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const start = startOfWeek(new Date());

    listWeekClasses(start, "golf")
      .then((slots) => {
        if (active) setWeek({ label: weekLabel(start), slots });
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const slots = week?.slots;
  const stats = [
    { label: "Scheduled sessions", value: slots?.length },
    {
      label: "Confirmed reservations",
      value: slots?.reduce((total, slot) => total + slot.reserved, 0),
    },
    {
      label: "Fully booked sessions",
      value: slots?.filter((slot) => slot.reserved >= slot.capacity).length,
    },
  ];

  return (
    <>
      <PageHeader
        title="Golf dashboard"
        subtitle={week?.label ?? "This week"}
        showGymOccupancy={false}
      />
      <div className="px-8 py-6">
        {error && (
          <p role="alert" className="mb-4 text-[13.5px] text-danger">
            Could not load this week&apos;s golf activity.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {stats.map(({ label, value }) => (
            <Card key={label}>
              <p className="text-[13px] text-black/50">{label}</p>
              <p className="mt-1 text-3xl font-medium">{value ?? "—"}</p>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
