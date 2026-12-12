const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createClient } = require("@supabase/supabase-js");
const ts = require("typescript");

const source = readFileSync(path.join(__dirname, "../functions/gym-reminders/index.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const HOUR = 3_600_000;

function reservation(index = 1) {
  return {
    id: `7ebf2cee-bc73-4994-a73a-${String(index).padStart(12, "0")}`,
    class_id: "b0088640-ccee-403e-86ad-f6a5d021985a",
    name: "Test Participant",
    email: `test-${index}@example.test`,
    class_name: "Mobility",
    instructor: "",
    class_date: "2030-06-01",
    class_start_time: "18:30:00",
    start_at: new Date(Date.now() + HOUR).toISOString(),
    reminder_attempts: 1,
  };
}

function setup(rows, options = {}) {
  const pending = new Map(rows.map(row => [row.id, row]));
  const updates = [];
  const messages = [];
  const calls = [];
  const env = {
    SUPABASE_URL: "https://supabase.example.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-key",
    BREVO_API_KEY: "test-key",
    BREVO_SENDER_NAME: "Test sender",
    BREVO_SENDER_EMAIL: "sender@example.test",
    CRON_SECRET: "test-secret",
    GYM_ACTIVE_STATUS: "confirmed",
    GYM_REMINDERS_MODE: "live",
    ...options.env,
  };
  let handler;
  class TestDate extends Date {
    static now() { return options.now ?? Date.now(); }
  }
  const runtime = { env: { get: key => env[key] }, serve: callback => { handler = callback; } };
  const mockDatabase = async (url, request) => {
    const resource = new URL(url);
    if (resource.pathname.endsWith("/rpc/claim_gym_reminder")) {
      const args = JSON.parse(request.body);
      calls.push(args);
      assert.equal(args.p_active_status, "confirmed");
      const id = args.p_test_id ?? pending.keys().next().value;
      const row = pending.get(id);
      pending.delete(id);
      return Response.json(row ? [row] : []);
    }
    assert.ok(resource.pathname.endsWith("/reservations"));
    const id = resource.searchParams.get("id").slice(3);
    const row = rows.find(candidate => candidate.id === id);
    assert.equal(resource.searchParams.get("reminder_state"), "eq.processing");
    assert.equal(resource.searchParams.get("reminder_attempts"), "eq.1");
    if (request.method === "PATCH") {
      updates.push({ id: row.id, ...JSON.parse(request.body) });
      return Response.json([{ id: row.id }]);
    }
    assert.equal(resource.searchParams.get("status"), "eq.confirmed");
    assert.equal(resource.searchParams.get("class_id"), `eq.${row.class_id}`);
    assert.equal(resource.searchParams.get("email"), `eq.${row.email}`);
    assert.equal(resource.searchParams.get("classes.kind"), "eq.gym");
    return Response.json([{
      created_at: new Date(Date.now() - 3 * HOUR).toISOString(),
      classes: options.revalidate?.(row) ?? { date: row.class_date, start_time: row.class_start_time },
    }]);
  };
  const mockProvider = async (url, request) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.ok(request.signal instanceof AbortSignal);
    messages.push(JSON.parse(request.body));
    return Response.json(options.providerBody ?? { messageId: "test-message-id" }, { status: options.providerStatus ?? 201 });
  };

  new Function("Deno", "fetch", "require", "exports", "Date", outputText)(
    runtime,
    mockProvider,
    name => {
      assert.match(name, /^npm:@supabase\/supabase-js@/);
      return { createClient: (url, key, config) => createClient(url, key, {
        ...config, global: { fetch: mockDatabase },
      }) };
    },
    {},
    TestDate,
  );
  const invoke = ({ secret = "test-secret", method = "POST" } = {}) => handler(new Request(
    "https://gym-reminders.example.test",
    { method, headers: { "x-cron-secret": secret }, body: method === "POST" ? '{"id":"ignored"}' : undefined },
  ));
  return { invoke, messages, updates, calls };
}

test("test mode uses only the configured UUID without resending", async () => {
  const row = reservation();
  row.start_at = new Date(Date.now() + 24 * HOUR).toISOString();
  const { invoke, messages, updates, calls } = setup([row, reservation(2)], {
    env: { GYM_REMINDERS_MODE: "test", GYM_REMINDER_TEST_ID: row.id },
  });
  assert.deepEqual(await (await invoke()).json(), { processed: 1, sent: 1, failed: 0, skipped: 0, testMode: true });
  assert.deepEqual(await (await invoke()).json(), { processed: 0, sent: 0, failed: 0, skipped: 0, testMode: true });
  assert.deepEqual(calls.map(args => args.p_test_id), [row.id, row.id]);
  assert.equal(messages[0].to[0].email, row.email);
  assert.match(messages[0].textContent, /Class: Mobility/);
  assert.doesNotMatch(messages[0].textContent, /Instructor:/);
  assert.equal(updates[0].reminder_state, "sent");
  assert.equal(updates[0].reminder_message_id, "test-message-id");
});

test("live mode handles 20 participants and skips a rescheduled class", async () => {
  const rows = Array.from({ length: 21 }, (_, i) => reservation(i + 1));
  const { invoke, messages, updates, calls } = setup(rows, {
    revalidate: row => ({ date: row === rows[0] ? "2030-06-02" : row.class_date, start_time: row.class_start_time }),
  });
  assert.deepEqual(await (await invoke()).json(), { processed: 20, sent: 19, failed: 0, skipped: 1, testMode: false });
  assert.equal(messages.length, 19);
  assert.equal(updates.find(row => row.id === rows[0].id).reminder_state, "failed");
  assert.ok(calls.every(args => args.p_test_id === null));
  assert.equal((await (await invoke()).json()).sent, 1);
});

test("Brevo 429 stops additional claims and records only failed outcomes", async () => {
  const { invoke, messages, updates, calls } = setup([reservation(1), reservation(2), reservation(3)], { providerStatus: 429 });
  assert.deepEqual(await (await invoke()).json(), { processed: 1, sent: 0, failed: 1, skipped: 0, testMode: false });
  assert.equal(calls.length, 1);
  assert.equal(messages.length, 1);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].reminder_state, "failed");
  assert.equal(updates[0].reminder_error, "Brevo HTTP 429");
});

test("a provider error or missing message ID is recorded without resubmission", async () => {
  for (const [provider, error] of [
    [{ providerStatus: 503 }, "Brevo HTTP 503"],
    [{ providerBody: {} }, "Brevo accepted the request without a message ID"],
  ]) {
    const { invoke, messages, updates } = setup([reservation()], provider);
    assert.equal((await (await invoke()).json()).failed, 1);
    assert.equal((await (await invoke()).json()).processed, 0);
    assert.equal(messages.length, 1);
    assert.equal(updates[0].reminder_state, "failed");
    assert.equal(updates[0].reminder_error, error);
  }
});

test("email displays the local class date and time in Alberta in winter and summer", async () => {
  for (const [date, start] of [
    ["2025-01-15", "2025-01-16T01:30:00Z"],
    ["2025-07-15", "2025-07-16T00:30:00Z"],
  ]) {
    const row = { ...reservation(), class_date: date, start_at: start, instructor: "Alex" };
    const { invoke, messages } = setup([row], {
      env: { GYM_REMINDERS_MODE: "test", GYM_REMINDER_TEST_ID: row.id },
      now: Date.parse(start) - HOUR,
    });
    assert.equal((await (await invoke()).json()).sent, 1);
    assert.match(messages[0].textContent, /Date: (Wednesday, January|Tuesday, July) 15, 2025/);
    assert.match(messages[0].textContent, /Start time: 6:30 p\.?m\.?/i);
    assert.match(messages[0].textContent, /Instructor: Alex/);
  }
});

test("authentication, POST method and explicit mode are required before claiming", async () => {
  const { invoke, calls } = setup([], { env: { CRON_SECRET: undefined } });
  assert.equal((await invoke()).status, 401);
  assert.equal((await invoke({ method: "GET" })).status, 405);
  assert.equal(calls.length, 0);
  for (const mode of [undefined, "unexpected", "test"]) {
    const { invoke, calls } = setup([], { env: { GYM_REMINDERS_MODE: mode, GYM_REMINDER_TEST_ID: "invalid" } });
    assert.equal((await invoke({ secret: "wrong" })).status, 401);
    assert.equal((await invoke()).status, 500);
    assert.equal(calls.length, 0);
  }
});
