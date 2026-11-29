// Phase 4 live checks: assignment API (4.1), report API + TTL (4.5), routine API (4.7).
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const CLIENT = "http://localhost:3000";
const API = "http://localhost:5000";
const stamp = Date.now();
const results = [];
const log = (name, pass, detail) => results.push({ name, pass, detail });

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const users = db.collection("users");

// Clear Better Auth rate-limit buckets so signups are not 429'd by an earlier run.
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
      name: `P4 ${prefix}`,
      email,
      password: "Check1234pass",
      phone: `016${String(stamp).slice(-6)}${index}`,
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

const req = (path, token, method = "GET", body) =>
  fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

const emails = [];
const cleanup = { assignments: [], routines: [], reports: [] };

try {
  // teacher (actor), moderator (routine-deny + staff), student (deny)
  const teacherAcc = await signup("p4teacher", 1);
  const modAcc = await signup("p4mod", 2);
  const studentAcc = await signup("p4student", 3);
  emails.push(teacherAcc.email, modAcc.email, studentAcc.email);

  await users.updateOne({ email: teacherAcc.email }, { $set: { role: "teacher", isApproved: true } });
  await users.updateOne({ email: modAcc.email }, { $set: { role: "moderator", isApproved: true } });

  const teacherToken = await tokenFor(teacherAcc.cookie);
  const modToken = await tokenFor(modAcc.cookie);
  const studentToken = await tokenFor(studentAcc.cookie);
  const studentDoc = await users.findOne({ email: studentAcc.email });

  log(
    "P4 setup accounts",
    !!teacherToken && !!modToken && !!studentToken,
    `teacher=${!!teacherToken} mod=${!!modToken} student=${!!studentToken}`
  );

  // ---------- 4.1 Assignment API ----------
  let r = await req("/api/assignments?page=1&limit=3");
  let b = await r.json();
  log(
    "4.1 GET /api/assignments envelope + pagination",
    r.status === 200 && b.success === true && Array.isArray(b.data) && !!b.pagination,
    `status=${r.status} n=${b?.data?.length} pagination=${JSON.stringify(b?.pagination)}`
  );

  // student cannot create
  r = await req("/api/assignments", studentToken, "POST", {
    title: "x", description: "y", targetYear: "2nd", deadline: new Date(Date.now() + 86400000).toISOString(),
  });
  log("4.1 student cannot create assignment (403)", r.status === 403, `status=${r.status}`);

  // teacher creates an ACTIVE assignment
  const futureIso = new Date(Date.now() + 3 * 86400000).toISOString();
  r = await req("/api/assignments", teacherToken, "POST", {
    title: `P4 active ${stamp}`,
    description: "active body",
    targetYear: "প্রাক্তন",
    deadline: futureIso,
    images: [],
  });
  b = await r.json();
  const activeId = b?.data?._id;
  if (activeId) cleanup.assignments.push(activeId);
  log(
    "4.1 create assignment + 'প্রাক্তন' targetYear + status=active",
    r.status === 201 && b.data?.targetYear === "প্রাক্তন" && b.data?.status === "active",
    `status=${r.status} targetYear=${b?.data?.targetYear} derived=${b?.data?.status}`
  );

  // teacher creates an EXPIRED assignment (past deadline) -> status derived on read
  r = await req("/api/assignments", teacherToken, "POST", {
    title: `P4 expired ${stamp}`,
    description: "expired body",
    targetYear: "1st",
    deadline: new Date(Date.now() - 86400000).toISOString(),
    images: [],
  });
  b = await r.json();
  const expiredId = b?.data?._id;
  if (expiredId) cleanup.assignments.push(expiredId);
  log(
    "4.1 past deadline derives status=expired on read",
    r.status === 201 && b.data?.status === "expired",
    `status=${r.status} derived=${b?.data?.status}`
  );

  // status filter returns only expired
  r = await req("/api/assignments?status=expired&limit=50");
  b = await r.json();
  const allExpired = (b.data ?? []).every((a) => a.status === "expired");
  log("4.1 status=expired filter is consistent", r.status === 200 && allExpired, `status=${r.status} n=${b?.data?.length} allExpired=${allExpired}`);

  // moderator may NOT edit a teacher-owned assignment
  if (activeId) {
    r = await req(`/api/assignments/${activeId}`, modToken, "PATCH", { title: "hijack" });
    log("4.1 owner-or-admin: moderator cannot edit teacher's assignment (403)", r.status === 403, `status=${r.status}`);
  }

  // ---------- 4.7 Routine API ----------
  r = await req("/api/routines?year=1st&limit=200");
  b = await r.json();
  log(
    "4.7 GET /api/routines envelope + pagination",
    r.status === 200 && b.success === true && Array.isArray(b.data) && !!b.pagination,
    `status=${r.status} n=${b?.data?.length}`
  );

  // student cannot create
  r = await req("/api/routines", studentToken, "POST", {
    year: "1st", day: "Saturday", section: "A", subjectName: "S", roomNo: "101", startTime: "9:00", endTime: "10:00",
  });
  log("4.7 student cannot create routine (403)", r.status === 403, `status=${r.status}`);

  // moderator cannot create (plan 4.7 explicit)
  r = await req("/api/routines", modToken, "POST", {
    year: "1st", day: "Saturday", section: "A", subjectName: "S", roomNo: "101", startTime: "9:00", endTime: "10:00",
  });
  log("4.7 CRITICAL moderator cannot create routine (403)", r.status === 403, `status=${r.status}`);

  // teacher CAN create
  r = await req("/api/routines", teacherToken, "POST", {
    year: "1st", day: "Saturday", section: "A", subjectName: `P4 ${stamp}`, roomNo: "101", startTime: "9:00", endTime: "10:00",
  });
  b = await r.json();
  if (b?.data?._id) cleanup.routines.push(b.data._id);
  log("4.7 teacher creates routine (201)", r.status === 201, `status=${r.status} day=${b?.data?.day}`);

  // invalid day rejected
  r = await req("/api/routines", teacherToken, "POST", {
    year: "1st", day: "Friday", section: "A", subjectName: "S", roomNo: "101", startTime: "9:00", endTime: "10:00",
  });
  log("4.7 invalid day (Friday) rejected (400)", r.status === 400, `status=${r.status}`);

  // ---------- 4.5 Report API ----------
  r = await req("/api/reports", studentToken, "POST", { studentId: String(studentDoc._id), message: "x" });
  log("4.5 student cannot create report (403)", r.status === 403, `status=${r.status}`);

  r = await req("/api/reports", teacherToken, "POST", {
    studentId: String(studentDoc._id),
    message: `P4 report ${stamp}`,
  });
  b = await r.json();
  const reportId = b?.data?._id;
  const expires = b?.data?.expiresAt ? new Date(b.data.expiresAt).getTime() : 0;
  const ~ /* eslint-disable-line */
  const days = (expires - Date.now()) / 86400000;
  log(
    "4.5 create report: expiresAt ≈ createdAt + 7 days",
    r.status === 201 && days > 6.9 && days < 7.1,
    `status=${r.status} expiresInDays=${days.toFixed(3)}`
  );

  // student sees own active reports with expiresAt in the future
  r = await req("/api/reports/mine", studentToken);
  b = await r.json();
  const mineHasIt = (b.data ?? []).some((x) => x._id === reportId);
  log("4.5 student /api/reports/mine shows the active report", r.status === 200 && mineHasIt, `status=${r.status} n=${b?.data?.length} found=${mineHasIt}`);

  // ---------- 4.5 TTL DELETION (plan checklist) ----------
  // Insert a report whose expiresAt is already in the past, then confirm Mongo's
  // TTL monitor removes it within its ~60s sweep.
  const pastId = new mongoose.Types.ObjectId();
  await db.collection("reports").insertOne({
    _id: pastId,
    reportedStudent: { userId: studentDoc._id, name: "TTL Probe" },
    reportedBy: { userId: teacherDocIdPlaceholder(), name: "P4", role: "teacher" },
    message: `P4 TTL probe ${stamp}`,
    expiresAt: new Date(Date.now() - 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const before = await db.collection("reports").findOne({ _id: pastId });
  log(
    "4.5 TTL fixture inserted with past expiresAt",
    !!before,
    `presentBefore=${!!before}`
  );

  // Poll up to ~130s for the TTL monitor to sweep it.
  let swept = false;
  for (let i = 0; i < 65; i++) {
    const still = await db.collection("reports").findOne({ _id: pastId });
    if (!still) {
      swept = true;
      log("4.5 CRITICAL TTL deleted the past-expiry report", true, `swept after ~${i * 2}s`);
      break;
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
  if (!swept) {
    log("4.5 CRITICAL TTL deleted the past-expiry report", false, "still present after ~130s");
  }
} catch (e) {
  log("P4 script execution", false, `${e?.name}: ${e?.message}`);
}

function teacherDocIdPlaceholder() {
  return new mongoose.Types.ObjectId();
}

// ---------- cleanup ----------
for (const id of cleanup.assignments) await db.collection("assignments").deleteOne({ _id: new mongoose.Types.ObjectId(id) });
for (const id of cleanup.routines) await db.collection("routines").deleteOne({ _id: new mongoose.Types.ObjectId(id) });
await db.collection("reports").deleteMany({ message: { $regex: `P4 report ${stamp}` } });
await db.collection("reports").deleteMany({ message: { $regex: `P4 TTL probe ${stamp}` } });

const found = await users.find({ email: { $in: emails } }).toArray();
const ids = found.map((d) => d._id);
const strIds = ids.map(String);
const delU = await users.deleteMany({ _id: { $in: ids } });
const delA = await db.collection("account").deleteMany({ userId: { $in: [...ids, ...strIds] } });
const delS = await db.collection("session").deleteMany({ userId: { $in: [...ids, ...strIds] } });
await db.collection("reports").deleteMany({ "reportedBy.name": "P4" });
console.log(`\ncleanup: users=${delU.deletedCount} accounts=${delA.deletedCount} sessions=${delS.deletedCount}`);

console.log("");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}\n      ${r.detail}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await mongoose.disconnect();
process.exit(failed ? 1 : 0);
