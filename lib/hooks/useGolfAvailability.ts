"use client";

import { useEffect, useState } from "react";
import type { GolfSelection, GolfSlot } from "@/lib/golf";
import { getGolfAvailability, golfError } from "@/lib/queries/golf";

interface Availability {
  key: string;
  slots: GolfSlot[];
  error?: string;
}

export function useGolfAvailability(
  { date, resourceId, holes, players }: GolfSelection,
  revision: number,
) {
  const key = [date, resourceId, holes, players, revision].join("|");
  const [result, setResult] = useState<Availability>();
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    if (!resourceId || !date) return;
    let active = true;
    getGolfAvailability({ date, resourceId, holes, players })
      .then((slots) => {
        if (active) setResult({ key, slots });
      })
      .catch((failure) => {
        if (active) setResult({
          key, slots: [], error: golfError(failure, "Could not load available times. Please try again."),
        });
      });
    return () => { active = false; };
  }, [date, resourceId, holes, players, key]);

  return {
    slots: current?.slots,
    error: current?.error,
    loading: Boolean(resourceId && date && !current),
  };
}
