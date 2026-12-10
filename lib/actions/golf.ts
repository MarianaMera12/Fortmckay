"use server";

import { createClient } from "@/lib/supabase/server";

import type {
  GolfContact,
  GolfSelection,
  GolfSlot,
} from "@/lib/golf";

import {
  golfError,
  golfAvailabilityChanged,
} from "@/lib/golf-errors";

import {
  sendGolfConfirmation,
} from "@/lib/notifications/golf";

const TIME_TAKEN =
  "This time slot is no longer available. Please select another time.";

export async function createPublicGolfReservationAction(
  selection: GolfSelection,
  contact: GolfContact
) {
  try {
    const supabase = await createClient();

    // 1. Verify availability
    const { data: slots, error: availabilityError } =
      await supabase.rpc("golf_availability", {
        p_date: selection.date,
        p_resource_id: selection.resourceId,
        p_holes_count: selection.holes,
        p_players_count: selection.players,
      });

    if (availabilityError) throw availabilityError;

    const slot = slots?.find(
  (item: GolfSlot) =>
    item.start_at === selection.startAt &&
    item.state === "available"
);

    if (!slot) {
      return {
        ok: false,
        conflict: true,
        message: TIME_TAKEN,
      } as const;
    }

    // 2. Create reservation
    const { data: id, error: reservationError } =
      await supabase.rpc("create_golf_reservation", {
        p_resource_id: selection.resourceId,
        p_start_at: selection.startAt,
        p_holes_count: selection.holes,
        p_players_count: selection.players,
        p_first_name: contact.first_name,
        p_last_name: contact.last_name,
        p_phone: contact.phone,
        p_email: contact.email,
      });

    if (reservationError) throw reservationError;

    // 3. Send confirmation email
    let emailSent = false;

    try {
      await sendGolfConfirmation({
        name: `${contact.first_name.trim()} ${contact.last_name.trim()}`,
        email: contact.email.trim(),
        start_at: slot.start_at,
        end_at: slot.end_at,
        holes_count: selection.holes,
        players_count: selection.players,
      });

      emailSent = true;

      console.log("Golf confirmation accepted by Brevo:", id);

    } catch (error) {
      console.error(
        "Golf confirmation email failed:",
        error instanceof Error
          ? error.message
          : "Unknown error"
      );
    }

    // 4. Return successful reservation
    return {
      ok: true,
      id,
      slot,
      emailSent,
    } as const;

  } catch (error) {
    return {
      ok: false,
      conflict: golfAvailabilityChanged(error),
      message: golfError(
        error,
        "Could not save your reservation. Please try again."
      ),
    } as const;
  }
}