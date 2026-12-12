import { createClient } from "npm:@supabase/supabase-js@2";

interface GolfReservation {
  id: string;
  name: string;
  email: string;
  start_at: string;
  end_at: string;
  holes_count: number;
  players_count: number;
  reminder_attempts: number;
}

const TIME_ZONE = "America/Edmonton";
const MAX_BATCH_SIZE = 5;

// ======================================================
// DATE FORMATTING
// ======================================================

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

// ======================================================
// SEND EMAIL
// ======================================================

async function sendGolfReminder(
  reservation: GolfReservation
) {
  const message = `
Hi ${reservation.name},

Just a friendly reminder about your upcoming golf session!

Reservation details:

Date: ${formatDate(reservation.start_at)}
Time: ${formatTime(reservation.start_at)} - ${formatTime(reservation.end_at)}
Round format: ${reservation.holes_count} holes
Players: ${reservation.players_count}
Duration: ${reservation.holes_count === 9 ? "1.5 hours" : "3 hours"}

Get ready to tee off. We look forward to seeing you!

Fort McKay Recreation
  `.trim();

  const response = await fetch(
    "https://api.brevo.com/v3/smtp/email",
    {
      method: "POST",
      headers: {
        "api-key": Deno.env.get("BREVO_API_KEY")!,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: Deno.env.get("BREVO_SENDER_NAME"),
          email: Deno.env.get("BREVO_SENDER_EMAIL"),
        },
        to: [
          {
            name: reservation.name,
            email: reservation.email,
          },
        ],
        subject: "Reminder: Your upcoming golf session",
        textContent: message,
      }),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new Error(`Brevo error: ${response.status}`);
  }

  const data = await response.json();

  if (!data.messageId) {
    throw new Error("Missing Brevo message ID");
  }

  return data.messageId as string;
}

// ======================================================
// EDGE FUNCTION
// ======================================================

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
    });
  }

  // Protect the function against unauthorized requests
  const cronSecret = Deno.env.get("CRON_SECRET");

  if (
    !cronSecret ||
    req.headers.get("x-cron-secret") !== cronSecret
  ) {
    return new Response("Unauthorized", {
      status: 401,
    });
  }

  try {
    const requiredSecrets = [
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
      "BREVO_API_KEY",
      "BREVO_SENDER_NAME",
      "BREVO_SENDER_EMAIL",
      "GOLF_ACTIVE_STATUS",
    ];

    for (const secret of requiredSecrets) {
      if (!Deno.env.get(secret)) {
        throw new Error(`Missing configuration: ${secret}`);
      }
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const activeStatus = Deno.env.get(
      "GOLF_ACTIVE_STATUS"
    )!;

    const testId =
      Deno.env.get("GOLF_REMINDER_TEST_ID")?.trim() || null;

    const results = {
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      testMode: Boolean(testId),
    };

    // Helper to update the reminder safely
    async function updateReminder(
      id: string,
      values: Record<string, unknown>
    ) {
      const { error } = await supabase
        .from("golf_reservations")
        .update(values)
        .eq("id", id)
        .eq("reminder_state", "processing")
        .select("id")
        .single();

      if (error) throw error;
    }

    // Process a limited batch
    for (let i = 0; i < MAX_BATCH_SIZE; i++) {
      const { data, error } = await supabase.rpc(
        "claim_golf_reminder",
        {
          p_active_status: activeStatus,
          p_test_id: testId,
        }
      );

      if (error) throw error;

      const reservation = data?.[0] as
        | GolfReservation
        | undefined;

      if (!reservation) break;

      results.processed++;

      // Verify that the reservation is still valid
      const { data: current, error: checkError } =
        await supabase
          .from("golf_reservations")
          .select("id")
          .eq("id", reservation.id)
          .eq("status", activeStatus)
          .eq("start_at", reservation.start_at)
          .eq("email", reservation.email)
          .eq("reminder_state", "processing")
          .gt("start_at", new Date().toISOString())
          .maybeSingle();

      if (checkError) throw checkError;

      if (!current) {
        await updateReminder(reservation.id, {
          reminder_state: "failed",
          reminder_error:
            "Reservation changed or is no longer active",
        });

        results.skipped++;
        continue;
      }

      // Send the reminder
      let messageId: string;

      try {
        messageId = await sendGolfReminder(reservation);

      } catch (failure) {
        const message =
          failure instanceof Error
            ? failure.message
            : "Unknown email error";

        await updateReminder(reservation.id, {
          reminder_state: "failed",
          reminder_error: message,
        });

        results.failed++;

        console.error(
          "Golf reminder failed:",
          reservation.id,
          message
        );

        continue;
      }

      // Record successful submission to Brevo
      await updateReminder(reservation.id, {
        reminder_state: "sent",
        reminder_sent_at: new Date().toISOString(),
        reminder_message_id: messageId,
        reminder_error: null,
      });

      results.sent++;

      console.log(
        "Golf reminder accepted by Brevo:",
        reservation.id
      );
    }

    return Response.json(results);

  } catch (error) {
    console.error("Golf reminders error:", error);

    return Response.json(
      {
        error: "Could not process golf reminders",
      },
      {
        status: 500,
      }
    );
  }
});