// Live check for GET /api/stats/overview (dashboard overview endpoint).
// Creates throwaway accounts, exercises the endpoint per role, then deletes
// every account it created. Mirrors scripts/tmp-p4-check.mjs.
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const CLIENT = "http://localhost:3000";
const API = "http://localhost:5000";
const stamp = Date.now();
const results = [];
const log = (name, pass, detail = "") =>
  results.push({ name, pass, detail });

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const users = db.collection("users");

// Clear Better Auth rate-limit buckets so signups are not 429'd.
const cols = await db.listCollections().toArray();
for (const c of cols) {
  if (/rate/i.test(c.name)) await db.collection(c.name).deleteMany({});
}

async function signup(prefix, index) {
  const email = `${prefix}${stamp}@example.com`;
  const res = await fetch(`${CLIENT}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: CLIENT },
    body: JSON.stringify({
      name: `OV ${prefix}`,
      email,
      password: "Check1234pass",
      phone: `017${String(stamp).slice(-6)}${index}`,
      year: "2nd",
    }),
  });
  const cookie = (res.headers.getSetCookie?.() ?? [])
    .map((c) => c.split(";")[0])
    .join("; ");
  return { email, status: res.status, cookie };
}

async function tokenFor(cookie) {
  const r = await fetch(`${CLIENT}/api/auth/token`, { headers: { cookie } });
  return (await r.json().catch(() => null))?.token ?? null;
}

const req = (path, token, method = "GET") =>
  fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });

const emails = [];

try {
  const teacherAcc = await signup("ovteacher", 1);
  const modAcc = await signup("ovmod", 2);
  const adminAcc = await signup("ovadmin", 3);
  const studentAcc = await signup("ovstudent", 4);
  emails.push(teacherAcc.email, modAcc.email, adminAcc.email, studentAcc.email);

  await users.updateOne(
    { email: teacherAcc.email },
    { $set: { role: "teacher", isApproved: true, year: "1st" } }
  );
  await users.updateOne(
    { email: modAcc.email },
    { $set: { role: "moderator", isApproved: true } }
  );
  await users.updateOne(
    { email: adminAcc.email },
    { $set: { role: "admin", isApproved: true } }
  );

  const teacherToken = await tokenFor(teacherAcc.cookie);
  const modToken = await tokenFor(modAcc.cookie);
  const adminToken = await tokenFor(adminAcc.cookie);
  const studentToken = await tokenFor(studentAcc.cookie);

  log(
    "setup tokens",
    !!teacherToken && !!modToken && !!adminToken && !!studentToken,
    `teacher=${!!teacherToken} mod=${!!modToken} admin=${!!adminToken} student=${!!studentToken}`
  );

  // --- student is rejected -------------------------------------------------
  const studentRes = await req("/api/stats/overview", studentToken);
  const studentBody = await studentRes.json().catch(() => null);
  log(
    "student denied 403",
    studentRes.status === 403 && studentBody?.success === false,
    `status=${studentRes.status}`
  );

  // --- no token ------------------------------------------------------------
  const anonRes = await req("/api/stats/overview", null);
  log("anonymous denied 401", anonRes.status === 401, `status=${anonRes.status}`);

  // --- teacher -------------------------------------------------------------
  const tRes = await req("/api/stats/overview", teacherToken);
  const tBody = await tRes.json().catch(() => null);
  const t = tBody?.data;
  log("teacher 200", tRes.status === 200 && tBody?.success === true, `status=${tRes.status}`);
  log(
    "teacher staff breakdown hidden",
    t?.metrics?.staff?.detailed === false &&
      t?.metrics?.staff?.moderators === null &&
      t?.metrics?.staff?.admins === null &&
      t?.metrics?.staff?.total === t?.metrics?.staff?.teachers,
    JSON.stringify(t?.metrics?.staff)
  );
  log(
    "teacher sees no approval entries",
    (t?.activity?.items ?? []).every((i) => i.kind !== "approval"),
    `kinds=${[...new Set((t?.activity?.items ?? []).map((i) => i.kind))].join(",")}`
  );
  log(
    "teacher charts present",
    Array.isArray(t?.charts?.studentsByYear) &&
      Array.isArray(t?.charts?.monthlyActivity) &&
      t.charts.monthlyActivity.length === 6,
    `months=${t?.charts?.monthlyActivity?.length}`
  );
  log(
    "teacher growth fields",
    (t?.metrics?.students?.growthPct === null ||
      typeof t?.metrics?.students?.growthPct === "number") &&
      ["up", "down", "flat"].includes(t?.metrics?.students?.trend),
    `growth=${t?.metrics?.students?.growthPct} trend=${t?.metrics?.students?.trend}`
  );

  // --- moderator -----------------------------------------------------------
  const mRes = await req("/api/stats/overview", modToken);
  const m = (await mRes.json().catch(() => null))?.data;
  log("moderator 200", mRes.status === 200, `status=${mRes.status}`);
  log(
    "moderator cannot see moderator/admin tallies",
    m?.metrics?.staff?.detailed === false && m?.metrics?.staff?.total === m?.metrics?.staff?.teachers,
    JSON.stringify(m?.metrics?.staff)
  );

  // --- admin ---------------------------------------------------------------
  const aRes = await req("/api/stats/overview", adminToken);
  const a = (await aRes.json().catch(() => null))?.data;
  log("admin 200", aRes.status === 200, `status=${aRes.status}`);
  log(
    "admin sees full staff breakdown",
    a?.metrics?.staff?.detailed === true &&
      typeof a?.metrics?.staff?.moderators === "number" &&
      typeof a?.metrics?.staff?.admins === "number" &&
      a.metrics.staff.total ===
        a.metrics.staff.teachers + a.metrics.staff.moderators + a.metrics.staff.admins,
    JSON.stringify(a?.metrics?.staff)
  );

  // --- months range --------------------------------------------------------
  const r12 = await req("/api/stats/overview?months=12", adminToken);
  const r3 = await req("/api/stats/overview?months=3", adminToken);
  const rBad = await req("/api/stats/overview?months=99", adminToken);
  const b12 = (await r12.json().catch(() => null))?.data;
  const b3 = (await r3.json().catch(() => null))?.data;
  const bBad = (await rBad.json().catch(() => null))?.data;
  log(
    "months range honoured",
    b12?.charts?.monthlyActivity?.length === 12 &&
      b3?.charts?.monthlyActivity?.length === 3 &&
      bBad?.charts?.monthlyActivity?.length === 6,
    `12=${b12?.charts?.monthlyActivity?.length} 3=${b3?.charts?.monthlyActivity?.length} bad=${bBad?.charts?.monthlyActivity?.length}`
  );

  // --- server-side search --------------------------------------------------
  // Pick a word that actually exists in the feed, so the assertion proves the
  // server filtered instead of returning an empty list.
  const unfiltered = a?.activity?.items ?? [];
  const sourceTitle = unfiltered[0]?.title ?? "";
  const term = sourceTitle
    .split(/\s+/)
    .filter((w) => w.length > 5)
    .sort((x, y) => y.length - x.length)[0];
  const sRes = await req(
    `/api/stats/overview?search=${encodeURIComponent(term ?? "")}`,
    modToken
  );
  const s = (await sRes.json().catch(() => null))?.data;
  const allMatch = (s?.activity?.items ?? []).every(
    (i) =>
      (i.title ?? "").toLowerCase().includes(term.toLowerCase()) ||
      (i.actor?.name ?? "").toLowerCase().includes(term.toLowerCase()) ||
      (i.detail ?? "").toLowerCase().includes(term.toLowerCase())
  );
  log(
    "search filters server-side",
    sRes.status === 200 && allMatch && (s?.activity?.total ?? 0) <= (a?.activity?.total ?? 0),
    `term="${term}" matched=${s?.activity?.total} of ${a?.activity?.total}`
  );

  // A search that matches nothing must come back empty, not unfiltered.
  const noneRes = await req(
    "/api/stats/overview?search=zzzzznotfoundzzzzz",
    modToken
  );
  const none = (await noneRes.json().catch(() => null))?.data;
  log(
    "search with no match returns empty",
    noneRes.status === 200 && none?.activity?.total === 0,
    `total=${none?.activity?.total}`
  );

  // --- growth contract -----------------------------------------------------
  const growth = a?.metrics?.students;
  log(
    "growth base is honest",
    growth?.growthPct === null || typeof growth?.growthPct === "number",
    `growthPct=${growth?.growthPct} added=${growth?.added} previous=${growth?.previous}`
  );

  // --- payload shape -------------------------------------------------------
  const first = (a?.activity?.items ?? [])[0];
  log(
    "activity entry shape",
    !first ||
      (typeof first.id === "string" &&
        typeof first.kind === "string" &&
        typeof first.title === "string" &&
        typeof first.at === "string" &&
        typeof first.href === "string" &&
        typeof first.actor?.name === "string"),
    first ? JSON.stringify({ ...first, actor: first.actor?.name }) : "no entries"
  );

  console.log("\n--- sample payload ---");
  console.log(
    JSON.stringify(
      {
        metrics: a?.metrics,
        studentsByYear: a?.charts?.studentsByYear,
        monthlyActivity: a?.charts?.monthlyActivity,
        activityTotal: a?.activity?.total,
        firstActivity: a?.activity?.items?.[0],
      },
      null,
      2
    )
  );
} finally {
  if (emails.length) {
    await users.deleteMany({ email: { $in: emails } });
  }
  await mongoose.disconnect();
}

console.log("\n--- results ---");
let failed = 0;
for (const r of results) {
  if (!r.pass) failed += 1;
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  -> ${r.detail}` : ""}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
