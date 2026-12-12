import "server-only";

import type { Database } from "@/types/supabase";
import { sendEmail } from "./brevo";

export type GymClassConfirmation = Database["public"]["Functions"]["reserve_class_with_confirmation"]["Returns"][number];

// Format the stored Edmonton calendar fields as-is. These Date values are
// inputs to Intl for localization and do not represent booking instants.
const classDateFormatter = new Intl.DateTimeFormat("en-CA", {
  dateStyle: "full",
  timeZone: "UTC",
});
const classTimeFormatter = new Intl.DateTimeFormat("en-CA", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

function formatClassTime(time: string) {
  return classTimeFormatter.format(new Date(`2000-01-01T${time.slice(0, 5)}:00Z`));
}

export async function sendGymClassConfirmation(booking: GymClassConfirmation) {
  const date = classDateFormatter.format(new Date(`${booking.class_date}T00:00:00Z`));
  const start = formatClassTime(booking.class_start_time);
  const end = formatClassTime(booking.class_end_time);
  const instructor = booking.instructor?.trim();
  const message = `
Hi ${booking.name},

Your fitness class booking has been successfully confirmed!

We're excited to have you join us at the Fort McKay Fitness Centre.

Your booking details:

Class: ${booking.class_name}
Date: ${date}
Time: ${start} – ${end}${instructor ? `\nInstructor: ${instructor}` : ""}

Please arrive a few minutes before your class begins.

We look forward to seeing you!

Best regards,
Fort McKay Recreation
  `.trim();

  return sendEmail(
    booking.email,
    "Booking confirmed – Your fitness class",
    message,
    AbortSignal.timeout(8_000),
  );
}
