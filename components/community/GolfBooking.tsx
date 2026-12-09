"use client";

import { useState } from "react";
import { ManageGolfModal } from "@/components/community/ManageGolfModal";
import { PublicSchedule } from "@/components/community/PublicSchedule";
import { Button } from "@/components/ui/Button";

/** Public golf page body: the slot calendar plus "Manage my booking". */
export function GolfBooking() {
  const [manageOpen, setManageOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <>
      <div className="mt-5">
        <Button variant="ghost" onClick={() => setManageOpen(true)}>
          Manage my booking
        </Button>
        <span className="ml-3 text-[13.5px] text-black/45">
          Cancel or change the time of a booking you already made.
        </span>
      </div>

      <PublicSchedule kind="golf" reloadKey={reloadKey} />

      <ManageGolfModal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        onChanged={() => setReloadKey((k) => k + 1)}
      />
    </>
  );
}
