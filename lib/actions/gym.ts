"use server";

import { sendGymClassConfirmation, type GymClassConfirmation } from "@/lib/notifications/gym";
import { createClient } from "@/lib/supabase/server";
import type { ReservationInput } from "@/lib/types";
import { isValidEmail } from "@/lib/utils";

const RESERVATION_ERROR = "Could not save your reservation. Please try again.";

function reservationError(message: string) {
  if (message.includes("CLASS_FULL")) {
    return "Sorry, this class just reached maximum capacity.";
  }
  if (message.includes("CLASS_PAST")) {
    return "This class has already happened and can no longer be reserved.";
  }
  if (message.includes("ALREADY_RESERVED")) {
    return "You're already booked into this class with that email — no need to book again.";
  }
  return RESERVATION_ERROR;
}

export async function createGymClassReservationAction(classId: string, input: ReservationInput) {
  if (typeof input?.name !== "string" || typeof input.phone !== "string" || typeof input.email !== "string") {
    return { ok: false, message: "Please fill in your name, phone and email." } as const;
  }

  const name = input.name.trim();
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !phone || !email) {
    return { ok: false, message: "Please fill in your name, phone and email." } as const;
  }
  if (!isValidEmail(email)) {
    return { ok: false, message: "That email address doesn't look right." } as const;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("reserve_class_with_confirmation", {
      p_class_id: classId,
      p_name: name,
      p_phone: phone,
      p_email: email,
    });
    if (error) return { ok: false, message: reservationError(error.message) } as const;

    const booking = data?.[0] as GymClassConfirmation | undefined;
    if (!booking?.reservation_id) {
      return { ok: false, message: "Could not verify your reservation. Please contact reception before trying again." } as const;
    }

    try {
      await sendGymClassConfirmation(booking);
      console.info("Gym class confirmation accepted by Brevo:", booking.reservation_id);
      return { ok: true, emailSent: true } as const;
    } catch {
      console.error("Gym class confirmation could not be verified:", booking.reservation_id);
      return { ok: true, emailSent: false } as const;
    }
  } catch {
    return { ok: false, message: RESERVATION_ERROR } as const;
  }
}
