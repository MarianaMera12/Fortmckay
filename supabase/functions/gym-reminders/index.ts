import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.116.0";
import type { Database, TablesUpdate } from "../../../types/supabase.ts";

type Claim = Database["public"]["Functions"]["claim_gym_reminder"]["Returns"][number];

const DATABASE_TIMEOUT_MS = 4_000;
const BREVO_TIMEOUT_MS = 8_000;
const RUN_BUDGET_MS = 48_000;
const CLAIM_BUDGET_MS = 3 * DATABASE_TIMEOUT_MS + BREVO_TIMEOUT_MS + 1_000;
const MAX_CONCURRENCY = 1;
const TWO_HOURS_MS = 2 * 60 * 60 * 1_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  dateStyle: "full",
  timeZone: "America/Edmonton",
});
const timeFormatter = new Intl.DateTimeFormat("en-CA", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "America/Edmonton",
});

function configuration() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("BREVO_API_KEY");
  const senderName = Deno.env.get("BREVO_SENDER_NAME");
  const senderEmail = Deno.env.get("BREVO_SENDER_EMAIL");
  const activeStatus = Deno.env.get("GYM_ACTIVE_STATUS");
  const mode = Deno.env.get("GYM_REMINDERS_MODE");
  const batchSize = Number(Deno.env.get("GYM_REMINDERS_BATCH_SIZE") ?? "20");
  if (!url || !/^https?:\/\//.test(url) || !URL.canParse(url) || !serviceKey?.trim() || !apiKey?.trim()
    || !senderName?.trim() || !senderEmail || !EMAIL.test(senderEmail)
    || activeStatus !== "confirmed" || (mode !== "live" && mode !== "test")
    || !Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
    return null;
  }
  const testId = mode === "test" ? Deno.env.get("GYM_REMINDER_TEST_ID")?.trim().toLowerCase() : null;
  if (mode === "test" && (!testId || !UUID.test(testId))) return null;
  return { url, serviceKey, apiKey, senderName, senderEmail, activeStatus, testId: testId ?? null, batchSize };
}

type Config = NonNullable<ReturnType<typeof configuration>>;

async function sendReminder(claim: Claim, config: Config) {
  const start = new Date(claim.start_at);
  const instructor = claim.instructor?.trim();
  const message = [
    `Hi ${claim.name},`,
    "",
    "Just a friendly reminder that your fitness class is coming up!",
    "",
    "Class details:",
    "",
    `Class: ${claim.class_name}`,
    `Date: ${dateFormatter.format(start)}`,
    `Start time: ${timeFormatter.format(start)}`,
    ...(instructor ? [`Instructor: ${instructor}`] : []),
    "",
    "Get ready to move! We look forward to seeing you.",
    "",
    "Fort McKay Recreation",
  ].join("\n");

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": config.apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: config.senderName, email: config.senderEmail },
        to: [{ name: claim.name, email: claim.email.trim() }],
        subject: "Reminder: Your upcoming fitness class",
        textContent: message,
      }),
      signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
    });
    if (!response.ok) {
      return { accepted: false, error: `Brevo HTTP ${response.status}`, rateLimited: response.status === 429 } as const;
    }
    const data = await response.json();
    const messageId: unknown = data?.messageId;
    if (typeof messageId !== "string" || !messageId.trim()) {
      return { accepted: false, error: "Brevo accepted the request without a message ID", rateLimited: false } as const;
    }
    return { accepted: true, messageId } as const;
  } catch {
    return { accepted: false, error: "Brevo request failed or timed out; outcome unknown", rateLimited: false } as const;
  }
}

async function updateReminder(
  supabase: SupabaseClient<Database>,
  claim: Claim,
  values: TablesUpdate<"reservations">,
) {
  const { data, error, status } = await supabase
    .from("reservations")
    .update(values)
    .eq("id", claim.id)
    .eq("reminder_state", "processing")
    .eq("reminder_attempts", claim.reminder_attempts)
    .select("id")
    .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS))
    .maybeSingle();
  if (error || !data) {
  console.error("Gym reminder update failed", {
    status,
    code: error?.code ?? "NO_MATCHING_RESERVATION",
  });

  throw new Error(
    "Could not record the outcome of a claimed reminder"
  );
}
}

async function revalidate(supabase: SupabaseClient<Database>, claim: Claim, config: Config) {
  const { data, error, status } = await supabase
    .from("reservations")
    .select("created_at, classes!inner(date, start_time)")
    .eq("id", claim.id)
    .eq("class_id", claim.class_id)
    .eq("email", claim.email)
    .eq("name", claim.name)
    .eq("status", config.activeStatus)
    .eq("reminder_state", "processing")
    .eq("reminder_attempts", claim.reminder_attempts)
    .eq("classes.kind", "gym")
    .abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS))
    .maybeSingle();
  if (error) {
  console.error("Gym reminder revalidation failed", {
    status,
    code: error.code,
  });

  return "unavailable";
}

  const now = Date.now();
  const startsAt = Date.parse(claim.start_at);
  const valid = data && data.classes.date === claim.class_date
    && data.classes.start_time === claim.class_start_time
    && EMAIL.test(claim.email.trim()) && startsAt > now
    && (config.testId || (startsAt <= now + TWO_HOURS_MS
      && Date.parse(data.created_at) <= startsAt - TWO_HOURS_MS));
  return valid ? "valid" : "changed";
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: { Allow: "POST" } });
  }
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (!cronSecret || request.headers.get("x-cron-secret") !== cronSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const config = configuration();
  if (!config) return Response.json({ error: "Invalid gym reminders configuration" }, { status: 500 });

  const supabase = createClient<Database>(
  config.url,
  config.serviceKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);
  const results = { processed: 0, sent: 0, failed: 0, skipped: 0, testMode: config.testId !== null };
  const limit = results.testMode ? 1 : config.batchSize;
  const deadline = performance.now() + RUN_BUDGET_MS;
  let claimsRequested = 0;
  let stop = false;
  let infrastructureError = false;

  async function processBatch(config: Config) {
  while (
    !stop &&
    claimsRequested < limit &&
    performance.now() + CLAIM_BUDGET_MS <= deadline
  ) {
    claimsRequested++;

    try {
      const claimStartedAt = performance.now();

      const { data, error, status } = await supabase
        .rpc("claim_gym_reminder", {
          p_active_status: config.activeStatus,
          p_test_id: config.testId,
        })
        .abortSignal(
          AbortSignal.timeout(DATABASE_TIMEOUT_MS)
        );

      if (error) {
        console.error("Gym reminder claim failed", {
          status,
          code: error.code,
          testMode: config.testId !== null,
          claimAttempt: claimsRequested,
          durationMs: Math.round(
            performance.now() - claimStartedAt
          ),
        });

        throw new Error("Could not claim a gym reminder");
      }

      // Recuperar la reserva seleccionada por la RPC.
      const claim = data?.[0];

      // No existen más reservas elegibles.
      if (!claim) {
        stop = true;
        return;
      }

      results.processed++;

      // Evitar procesar otras reservas en modo test.
      if (config.testId !== null && claim.id !== config.testId) {
        throw new Error(
          "Claim returned a reservation outside test scope"
        );
      }

      const validity = await revalidate(supabase, claim, config);
        if (validity !== "valid") {
          const unavailable = validity === "unavailable";
          if (unavailable) {
            results.failed++;
            infrastructureError = true;
            stop = true;
          } else {
            results.skipped++;
          }
          await updateReminder(supabase, claim, {
            reminder_state: "failed",
            reminder_error: unavailable ? "Could not revalidate reservation" : "Reservation or class changed or is no longer active",
          });
          continue;
        }

        // This database check cannot be atomic with the external send.
        const outcome = await sendReminder(claim, config);
        if (!outcome.accepted) {
          results.failed++;
          if (outcome.rateLimited) stop = true;
          console.error("Gym reminder email failed:", outcome.error);
          await updateReminder(supabase, claim, { reminder_state: "failed", reminder_error: outcome.error });
        } else {
          results.sent++;
          await updateReminder(supabase, claim, {
            reminder_state: "sent",
            reminder_sent_at: new Date().toISOString(),
            reminder_message_id: outcome.messageId,
            reminder_error: null,
          });
        }
      } catch (error) {
        infrastructureError = true;
        stop = true;
        console.error("Gym reminder database step did not finish:", error instanceof Error ? error.message : "Unknown error");
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENCY, limit) }, () => processBatch(config)));
  if (infrastructureError) {
    return Response.json({ ...results, error: "Could not complete gym reminders" }, { status: 500 });
  }
  return Response.json(results);
});
