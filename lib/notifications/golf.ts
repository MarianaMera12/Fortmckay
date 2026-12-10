import "server-only";
import { sendEmail } from "./brevo";

interface GolfEmailData {
  name: string;
  email: string;
  start_at: string;
  end_at: string;
  holes_count: number;
  players_count: number;
}

const TIME_ZONE = "America/Edmonton";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "full",
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

// Reservation details shared by both emails
function reservationDetails(reservation: GolfEmailData) {
  return `
Date: ${formatDate(reservation.start_at)}
Time: ${formatTime(reservation.start_at)} - ${formatTime(reservation.end_at)}
Round format: ${reservation.holes_count} holes
Players: ${reservation.players_count}
Duration: ${reservation.holes_count === 9 ? "1.5 hours" : "3 hours"}
  `.trim();
}

// Confirmation email
export async function sendGolfConfirmation(
  reservation: GolfEmailData
) {
  const message = `
Hi ${reservation.name},

Your golf reservation has been confirmed!

Reservation details:

${reservationDetails(reservation)}

We look forward to seeing you!

Fort McKay
  `.trim();

  return sendEmail(
    reservation.email,
    "Your golf reservation is confirmed!",
    message
  );
}

// Reminder email
export async function sendGolfReminder(
  reservation: GolfEmailData
) {
  const message = `
Hi ${reservation.name},

Just a friendly reminder about your upcoming golf session!

Reservation details:

${reservationDetails(reservation)}

Get ready to tee off. We look forward to seeing you!

Fort McKay
  `.trim();

  return sendEmail(
    reservation.email,
    "Reminder: Your upcoming golf session",
    message
  );
}