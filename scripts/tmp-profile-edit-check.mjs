// Live QA for the /profile/edit rework: Better Auth update-user guard rails
// (locked department/email, input:false rejection of role flags), the
// /api/users/profile read, studentId uniqueness, and the session-log APIs
// (list-sessions / revoke-session / revoke-other-sessions).
// Mirrors tmp-p4-check.mjs: run with cwd = server/; needs client :3000,
// Express :5000 and the Atlas DB; deletes every account/doc it creates.
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const CLIENT = process.env.CLIENT_URL || "http://localhost:3000";
const API = `http://localhost:${process.env.PORT || 5000}`;
const PASSWORD = "Check1234pass";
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

const cookiesOf = (res) =>
  (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");

async function signup(prefix, extra = {}) {
  // Better Auth stores emails lowercased, so queries must match that.
  const email = `${prefix}${stamp}@example.com`.toLowerCase();
  const res = await fetch(`${CLIENT}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: CLIENT },
    body: JSON.stringify({
      name: `QA ${prefix}`,
      email,
      password: PASSWORD,
      ...extra,
    }),
  });
  return { email, status: res.status, cookie: cookiesOf(res) };
}

async function signin(email) {
  const res = await fetch(`${CLIENT}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: CLIENT },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  return { status: res.status, cookie: cookiesOf(res) };
}

async function tokenFor(cookie) {
  const r = await fetch(`${CLIENT}/api/auth/token`, { headers: { cookie } });
  const token = (await r.json().catch(() => null))?.token ?? null;
  return { status: r.status, token };
}

async function authPost(path, cookie, body = {}) {
  const res = await fetch(`${CLIENT}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: CLIENT, cookie },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function listSessions(cookie) {
  const r = await fetch(`${CLIENT}/api/auth/list-sessions`, { headers: { cookie } });
  const body = await r.json().catch(() => null);
  return { status: r.status, list: Array.isArray(body) ? body : (body?.sessions ?? []) };
}

const emails = [];

try {
  // ---------- hostile signup: truthy role is rejected flat out ----------
  const evil = await signup("evilsu", { role: "admin" });
  emails.push(evil.email);
  const evilDoc = await users.findOne({ email: evil.email });
  log(
    "signup sending role=admin is rejected (input:false)",
    evil.status === 400 && !evilDoc,
    `status=${evil.status} rejected=${!evilDoc}`
  );

  // ---------- setup ----------
  const userA = await signup("profileA", {
    department: "Physics", // defaultValue must win on create
    isApproved: false, // falsy flags are dropped; the create hook re-derives
    isBlocked: false,
  });
  const userB = await signup("profileB");
  emails.push(userA.email, userB.email);

  log(
    "setup: two temp accounts signed up",
    userA.status === 200 && userB.status === 200 && !!userA.cookie && !!userB.cookie,
    `A=${userA.status} B=${userB.status} cookieA=${!!userA.cookie} cookieB=${!!userB.cookie}`
  );

  const docA0 = await users.findOne({ email: userA.email });
  log(
    "signup forces department=Social Work and derives role flags",
    docA0?.department === "Social Work" && docA0?.role === "student" &&
      docA0?.isApproved === true && docA0?.isBlocked === false,
    `department=${docA0?.department} role=${docA0?.role} isApproved=${docA0?.isApproved} isBlocked=${docA0?.isBlocked}`
  );

  const tokenA = await tokenFor(userA.cookie);
  log(
    "Express Bearer token minted from the session cookie",
    tokenA.status === 200 && !!tokenA.token,
    `status=${tokenA.status}`
  );

  // ---------- GET /api/users/profile ----------
  let r = await fetch(`${API}/api/users/profile`, {
    headers: { authorization: `Bearer ${tokenA.token}` },
  });
  let b = await r.json();
  log(
    "GET /api/users/profile returns the account",
    r.status === 200 && b.success === true && b.data?.email === userA.email &&
      b.data?.name === docA0?.name,
    `status=${r.status} email=${b?.data?.email}`
  );

  // ---------- valid update (the ProfileEdit payload shape) ----------
  const bio = "আমি সমাজকর্ম বিভাগের একজন শিক্ষার্থী। ".repeat(20).slice(0, 250);
  const payload = {
    name: "রিয়া আহমেদ",
    phone: "+8801712345678",
    bio,
    address: "সখিপুর, টাঙ্গাইল",
    year: "2nd",
    semester: "১ম সেমিস্টার",
    studentId: `SWQA-${stamp}`,
  };
  let upd = await authPost("/api/auth/update-user", userA.cookie, payload);
  let doc = await users.findOne({ email: userA.email });
  log(
    "update-user persists the editable fields (bio lands at exactly 250)",
    upd.status === 200 && doc?.name === payload.name && doc?.phone === payload.phone &&
      doc?.bio?.length === 250 && doc?.address === payload.address &&
      doc?.studentId === payload.studentId && doc?.year === "2nd" &&
      doc?.semester === payload.semester,
    `status=${upd.status} name=${doc?.name} phone=${doc?.phone} bioLen=${doc?.bio?.length} studentId=${doc?.studentId}`
  );

  r = await fetch(`${API}/api/users/profile`, {
    headers: { authorization: `Bearer ${tokenA.token}` },
  });
  b = await r.json();
  log(
    "GET /api/users/profile reflects the update",
    r.status === 200 && b.data?.studentId === payload.studentId &&
      b.data?.phone === payload.phone,
    `status=${r.status} studentId=${b?.data?.studentId}`
  );

  // ---------- locked fields ----------
  upd = await authPost("/api/auth/update-user", userA.cookie, { department: "Physics" });
  doc = await users.findOne({ email: userA.email });
  log(
    "update-user rejects department (400 FIELD_NOT_ALLOWED)",
    upd.status === 400 &&
      /FIELD_NOT_ALLOWED|department is not allowed/i.test(JSON.stringify(upd.json)) &&
      doc?.department === "Social Work",
    `status=${upd.status} department=${doc?.department} body=${JSON.stringify(upd.json)?.slice(0, 120)}`
  );

  upd = await authPost("/api/auth/update-user", userA.cookie, { email: "new@example.com" });
  doc = await users.findOne({ email: userA.email });
  log(
    "update-user rejects email (400 EMAIL_CAN_NOT_BE_UPDATED)",
    upd.status === 400 &&
      /EMAIL_CAN_NOT_BE_UPDATED/i.test(JSON.stringify(upd.json)) &&
      doc?.email === userA.email,
    `status=${upd.status} email=${doc?.email} body=${JSON.stringify(upd.json)?.slice(0, 120)}`
  );

  upd = await authPost("/api/auth/update-user", userA.cookie, {
    role: "admin",
    isBlocked: true,
  });
  doc = await users.findOne({ email: userA.email });
  log(
    "update-user cannot escalate role/isBlocked (rejected, DB unchanged)",
    upd.status === 400 && doc?.role === "student" && doc?.isBlocked === false,
    `status=${upd.status} role=${doc?.role} isBlocked=${doc?.isBlocked} body=${JSON.stringify(upd.json)?.slice(0, 120)}`
  );

  // ---------- duplicate studentId (unique sparse index) ----------
  upd = await authPost("/api/auth/update-user", userB.cookie, {
    studentId: payload.studentId,
  });
  const docB = await users.findOne({ email: userB.email });
  log(
    "duplicate studentId is rejected and B stays clean",
    upd.status >= 400 && docB?.studentId !== payload.studentId,
    `status=${upd.status} studentId=${docB?.studentId} body=${JSON.stringify(upd.json)?.slice(0, 140)}`
  );

  // ---------- session log ----------
  const s1 = await signin(userA.email);
  const s2 = await signin(userA.email);
  const listed = await listSessions(userA.cookie);
  const sorted = [...listed.list].sort(
    (x, y) => new Date(x.createdAt) - new Date(y.createdAt)
  );
  log(
    "list-sessions returns all three sessions",
    listed.status === 200 && sorted.length === 3,
    `status=${listed.status} n=${sorted.length}`
  );

  const [oldest, middle] = sorted;
  let rv = await authPost("/api/auth/revoke-session", userA.cookie, {
    token: middle?.token,
  });
  const listed2 = await listSessions(userA.cookie);
  const middleGone = !listed2.list.some((s) => s.token === middle?.token);
  log(
    "revoke-session removes exactly that device",
    rv.status === 200 && middleGone && listed2.list.length === 2,
    `status=${rv.status} n=${listed2.list.length} revokedGone=${middleGone}`
  );

  rv = await authPost("/api/auth/revoke-other-sessions", userA.cookie);
  const listed3 = await listSessions(userA.cookie);
  log(
    "revoke-other-sessions keeps only the current session",
    rv.status === 200 && listed3.list.length === 1 &&
      listed3.list[0]?.token === oldest?.token,
    `status=${rv.status} n=${listed3.list.length} keptOldest=${listed3.list[0]?.token === oldest?.token}`
  );

  const dead = await tokenFor(s2.cookie);
  log(
    "known cookieCache trade-off: revoked session still mints an API token until its cached JWT expires (site-wide jwt/7d cache)",
    dead.status === 200 && !!dead.token,
    `status=${dead.status} minted=${!!dead.token} (list-sessions/sensitive endpoints read the DB, so revocation is enforced there)`
  );

  // Sensitive endpoints re-read the session store (disableCookieCache), so a
  // revoked-but-cached cookie must be refused there.
  const deadSensitive = await authPost("/api/auth/revoke-session", s2.cookie, {
    token: oldest?.token,
  });
  log(
    "revoked session cannot perform authoritative actions (401)",
    deadSensitive.status === 401,
    `status=${deadSensitive.status} body=${JSON.stringify(deadSensitive.json)?.slice(0, 120)}`
  );

  const alive = await tokenFor(userA.cookie);
  r = await fetch(`${API}/api/users/profile`, {
    headers: { authorization: `Bearer ${alive.token ?? ""}` },
  });
  log(
    "surviving session still reaches /api/users/profile",
    alive.status === 200 && r.status === 200,
    `tokenStatus=${alive.status} profileStatus=${r.status}`
  );
} catch (e) {
  log("QA script execution", false, `${e?.name}: ${e?.message}`);
}

// ---------- cleanup ----------
const found = await users.find({ email: { $in: emails } }).toArray();
const ids = found.map((d) => d._id);
const strIds = ids.map(String);
const delU = await users.deleteMany({ _id: { $in: ids } });
const delA = await db
  .collection("account")
  .deleteMany({ userId: { $in: [...ids, ...strIds] } });
const delS = await db
  .collection("session")
  .deleteMany({ userId: { $in: [...ids, ...strIds] } });
console.log(
  `\ncleanup: users=${delU.deletedCount} accounts=${delA.deletedCount} sessions=${delS.deletedCount}`
);

console.log("");
for (const res of results)
  console.log(`${res.pass ? "PASS" : "FAIL"}  ${res.name}\n      ${res.detail}`);
const failed = results.filter((res) => !res.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await mongoose.disconnect();
process.exit(failed ? 1 : 0);
