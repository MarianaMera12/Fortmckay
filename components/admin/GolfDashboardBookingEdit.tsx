"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { GOLF_MAX_PLAYERS } from "@/lib/queries/golf";
import {
  GOLF_BOOKING_STATUSES,
  type GolfDashboardBooking,
} from "@/lib/golf-dashboard";

const playerOptions = Array.from({ length: GOLF_MAX_PLAYERS }, (_, index) => {
  const count = String(index + 1);
  return { value: count, label: count };
});

export function GolfDashboardBookingEdit({
  booking,
  onClose,
  onSave,
}: {
  booking: GolfDashboardBooking;
  onClose: () => void;
  onSave: (booking: GolfDashboardBooking) => void;
}) {
  const [players, setPlayers] = useState(String(booking.players));
  const [status, setStatus] = useState(booking.status);

  return (
    <Modal open title="Edit reservation" subtitle={booking.memberName} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ ...booking, players: Number(players), status });
        }}
      >
        <div className="grid gap-3.5 sm:grid-cols-2">
          <SelectField label="Players" value={players} onChange={setPlayers} options={playerOptions} />
          <SelectField
            label="Status"
            value={status}
            onChange={setStatus}
            options={[...GOLF_BOOKING_STATUSES]}
          />
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}
