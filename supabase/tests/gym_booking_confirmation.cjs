const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

const root = path.resolve(__dirname, "../..");
const classId = "c1ffcf28-8e56-4485-ac45-de6a29819eee";
const booking = {
  reservation_id: "63a55835-b376-4ace-87d5-8e022f53abe5",
  name: "Stored Guest",
  email: "stored@example.test",
  class_name: "Mobility",
  instructor: "Alex",
  class_date: "2027-01-05",
  class_start_time: "18:30:00",
  class_end_time: "19:15:00",
};
const input = { name: " Web Guest ", phone: " 5551234567 ", email: " WEB@EXAMPLE.TEST " };
const compiled = new Map();

function setup(rpc, send = async () => Response.json({ messageId: "test-message" }, { status: 201 })) {
  const messages = [];
  const load = file => {
    if (!compiled.has(file)) {
      const source = readFileSync(file, "utf8");
      compiled.set(file, ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText);
    }
    const exports = {};
    const getModule = name => {
      if (name === "server-only") return {};
      if (name === "@/lib/supabase/server") return { createClient: async () => ({ rpc }) };
      const resolved = name.startsWith("@/") ? path.resolve(root, name.slice(2)) : path.resolve(path.dirname(file), name);
      return load(resolved + ".ts");
    };
    const fetch = async (url, request) => {
      assert.equal(url, "https://api.brevo.com/v3/smtp/email");
      assert.equal(request.method, "POST");
      messages.push({ body: JSON.parse(request.body), signal: request.signal });
      return send(request);
    };
    new Function("require", "exports", "fetch", "process", "console", compiled.get(file))(
      getModule, exports, fetch,
      { env: { BREVO_API_KEY: "test-key", BREVO_SENDER_EMAIL: "sender@example.test", BREVO_SENDER_NAME: "Test sender" } },
      { info() {}, log() {}, error() {} },
    );
    return exports;
  };
  const { createGymClassReservationAction } = load(path.join(root, "lib/actions/gym.ts"));
  const { createPublicGolfReservationAction } = load(path.join(root, "lib/actions/golf.ts"));
  return { reserve: createGymClassReservationAction, reserveGolf: createPublicGolfReservationAction, messages };
}

test("Gym sends the official booking details after insertion and does not send for a duplicate", async () => {
  let calls = 0;
  const { reserve, messages } = setup(async (name, args) => {
    calls++;
    assert.equal(name, "reserve_class_with_confirmation");
    assert.deepEqual(args, {
      p_class_id: classId, p_name: "Web Guest", p_phone: "5551234567", p_email: "web@example.test",
    });
    return calls === 1 ? { data: [booking] } : { error: { message: "ALREADY_RESERVED" } };
  });
  assert.deepEqual(await reserve(classId, input), { ok: true, emailSent: true });
  assert.match((await reserve(classId, input)).message, /already booked/);
  assert.equal(messages.length, 1);
  const [{ body, signal }] = messages;
  assert.ok(signal instanceof AbortSignal);
  assert.deepEqual(body.to, [{ email: booking.email }]);
  assert.equal(body.subject, "Booking confirmed – Your fitness class");
  assert.match(body.textContent, /Hi Stored Guest,/);
  assert.match(body.textContent, /Class: Mobility\nDate: Tuesday, January 5, 2027/);
  assert.match(body.textContent, /Time: 6:30 p\.?m\.? – 7:15 p\.?m\.?\nInstructor: Alex/i);
  assert.match(body.textContent, /Best regards,\nFort McKay Recreation$/);
});

test("a full class, an RPC failure or an empty result sends no confirmation", async () => {
  for (const result of [
    { error: { message: "CLASS_FULL" } },
    { error: { message: "Unexpected database error" } },
    { data: [] },
  ]) {
    const { reserve, messages } = setup(async () => result);
    assert.equal((await reserve(classId, input)).ok, false);
    assert.equal(messages.length, 0);
  }
});

test("Brevo failure or timeout keeps the reservation successful without retrying", async () => {
  for (const send of [
    async () => new Response(null, { status: 503 }),
    async () => { throw new DOMException("Aborted", "TimeoutError"); },
  ]) {
    const { reserve, messages } = setup(async () => ({ data: [booking] }), send);
    assert.deepEqual(await reserve(classId, input), { ok: true, emailSent: false });
    assert.equal(messages.length, 1);
  }
});

test("a summer evening keeps the local calendar date and omits a blank instructor", async () => {
  const { reserve, messages } = setup(async () => ({
    data: [{ ...booking, class_date: "2027-07-06", class_start_time: "23:00:00", class_end_time: "23:45:00", instructor: "  " }],
  }));
  assert.equal((await reserve(classId, input)).emailSent, true);
  assert.match(messages[0].body.textContent, /Date: Tuesday, July 6, 2027/);
  assert.match(messages[0].body.textContent, /Time: 11:00 p\.?m\.? – 11:45 p\.?m\.?/i);
  assert.doesNotMatch(messages[0].body.textContent, /Instructor:/);
});

test("Golf still sends its original confirmation without the Gym timeout", async () => {
  const slot = { start_at: "2027-01-05T18:30:00Z", end_at: "2027-01-05T20:00:00Z", state: "available" };
  const { reserveGolf, messages } = setup(async name => {
    if (name === "golf_availability") return { data: [slot] };
    assert.equal(name, "create_golf_reservation");
    return { data: booking.reservation_id };
  });
  const result = await reserveGolf(
    { startAt: slot.start_at, resourceId: classId, date: "2027-01-05", holes: 9, players: 1 },
    { first_name: "Golf", last_name: "Guest", phone: "5551234567", email: "golf@example.test" },
  );
  assert.equal(result.emailSent, true);
  assert.equal(messages[0].signal, undefined);
  assert.equal(messages[0].body.subject, "Your golf reservation is confirmed!");
});
