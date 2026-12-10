import "server-only";

import type { GymClass } from "@/lib/types";
import { formatTime } from "@/lib/utils";
import { sendEmail } from "./brevo";

interface GymClassEmailData {
  name: string;
  email: string;
  gymClass: Pick<GymClass, "name" | "instructor" | "date" | "start_time" | "end_time">;
}

const classDateFormatter = new Intl.DateTimeFormat("en-CA", {
  dateStyle: "full",
  timeZone: "UTC",
});

export async function sendGymClassConfirmation({ name, email, gymClass }: GymClassEmailData) {
  // The date and times in classes are already local to Edmonton.
  const date = classDateFormatter.format(new Date(`${gymClass.date}T00:00:00Z`));
  const time = `${formatTime(gymClass.start_time)} – ${formatTime(gymClass.end_time)}`;
  const message = `
Hi ${name},

Your gym class reservation has been confirmed!

Class: ${gymClass.name}
Instructor: ${gymClass.instructor}
Date: ${date}
Time: ${time} (Edmonton time)

We look forward to seeing you!

Fort McKay
  `.trim();

  return sendEmail(email, "Your gym class reservation is confirmed!", message);
}
