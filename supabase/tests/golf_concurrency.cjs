const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomInt, randomUUID } = require("node:crypto");
const { createInterface } = require("node:readline");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");

const connection = process.env.GOLF_TEST_DB;

function startPsql() {
  const url = new URL(connection);
  const processHandle = spawn("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1"], {
    env: {
      ...process.env,
      PGHOST: url.hostname.replace(/^\[|\]$/g, ""),
      PGPORT: url.port || "5432",
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  processHandle.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  processHandle.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  const exit = new Promise((resolve) => {
    processHandle.on("error", (error) => resolve({ code: -1, stdout, stderr: error.message }));
    processHandle.on("close", (code) => resolve({ code, stdout, stderr }));
  });
  return { processHandle, exit };
}

async function sql(statement) {
  const session = startPsql();
  session.processHandle.stdin.end(statement);
  const result = await session.exit;
  assert.equal(result.code, 0, result.stderr);
  return result.stdout.trim();
}

function nextLine(session) {
  return new Promise((resolve, reject) => {
    const lines = createInterface({ input: session.processHandle.stdout, terminal: false });
    const timeout = setTimeout(() => {
      lines.close();
      reject(new Error("PostgreSQL session did not reach the expected step."));
    }, 5000);
    lines.once("line", (line) => {
      clearTimeout(timeout);
      lines.close();
      resolve(line);
    });
    session.exit.then((result) => {
      clearTimeout(timeout);
      lines.close();
      reject(new Error(result.stderr || "PostgreSQL session closed early."));
    });
  });
}

test("PostgreSQL admits one of two simultaneous overlapping Golf reservations", {
  skip: connection ? false : "Set GOLF_TEST_DB to a disposable migrated PostgreSQL database.",
}, async () => {
  const destination = new URL(connection);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(destination.hostname), "Use a local test database.");
  const resource = randomUUID();
  const email = `${resource}@example.test`;
  const secondEmail = `second-${email}`;
  const phoneSuffix = randomInt(1000, 9999);
  const phone = `780555${phoneSuffix}`;
  const secondPhone = `587555${phoneSuffix}`;
  const timestamp = await sql("select golf_private.edmonton_instant(golf_private.edmonton_local(now())::date + 90 + time '08:00');");
  assert.match(timestamp, /^[0-9 :+-]+$/);
  const start = `'${timestamp}'::timestamptz`;
  await sql(`insert into public.resources (id, name, capacity) values ('${resource}', 'Concurrency test bay', 4);`);
  const winner = startPsql();
  const challenger = startPsql();

  try {
    const ready = nextLine(winner);
    winner.processHandle.stdin.write(`
      begin;
      set local role anon;
      select public.create_golf_reservation('${resource}', ${start}, 9, 1,
        'Concurrency', 'Winner', '${phone}', '${email}');
    `);
    assert.match(await ready, /^[\da-f-]{36}$/i, "The first booking is uncommitted.");

    const pidLine = nextLine(challenger);
    challenger.processHandle.stdin.write("select pg_backend_pid();\n");
    const pid = Number(await pidLine);
    assert.ok(Number.isInteger(pid) && pid > 0);
    challenger.processHandle.stdin.end(`
      \\set VERBOSITY verbose
      set role anon;
      select public.create_golf_reservation('${resource}', ${start}, 18, 1,
        'Concurrency', 'Challenger', '${secondPhone}', '${secondEmail}');
    `);

    let waiting = false;
    for (let attempt = 0; attempt < 25 && !waiting; attempt++) {
      waiting = (await sql(`select exists (select 1 from pg_locks where pid = ${pid} and not granted);`)) === "t";
      if (!waiting) await delay(100);
    }
    assert.ok(waiting, "The second writer must wait while the first writer is uncommitted.");
    winner.processHandle.stdin.end("commit;\n");
    assert.equal((await winner.exit).code, 0);
    const failed = await challenger.exit;
    assert.notEqual(failed.code, 0);
    assert.match(failed.stderr, /23P01/);
    assert.equal(await sql(`select count(*) from public.golf_reservations where resource_id = '${resource}';`), "1");
    assert.equal(await sql(`select count(*) from public.golf_members where email = '${secondEmail}';`), "0");
  } finally {
    winner.processHandle.kill();
    challenger.processHandle.kill();
    await Promise.all([winner.exit, challenger.exit]);
    await sql(`
      delete from public.golf_reservations where resource_id = '${resource}';
      delete from public.resources where id = '${resource}';
      delete from public.golf_members where email in ('${email}', '${secondEmail}');
      delete from golf_private.booking_quota
      where contact_hash in (
        sha256(convert_to('email:${email}', 'UTF8')),
        sha256(convert_to('phone:${phone}', 'UTF8'))
      );
    `);
  }
});
