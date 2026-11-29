/**
 * Seed the first admin (and a companion approved teacher + a few students)
 * for local development / QA.
 *
 * Why a script: admin bootstrapping through the public signup is impossible by
 * design (client/src/lib/auth.js sets role/isApproved with `input: false` and
 * re-derives them in databaseHooks). So we sign up through Better Auth's own
 * flow (correct password hashing + hooks), then promote/approve via the DB.
 *
 * Run:  node scripts/seed-admin.mjs            (workdir: server/)
 * Env:  SEED_PASSWORD  -> override the dev password (default: random, printed)
 *       MONGODB_URI    -> read from client/.env.local if not already set
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import crypto from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");

// Load the client's env so the auth instance sees MONGODB_URI + BETTER_AUTH_SECRET.
const clientEnvPath = resolve(repoRoot, "client", ".env.local");
if (existsSync(clientEnvPath)) {
  for (const raw of readFileSync(clientEnvPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

if (!process.env.MONGODB_URI) {
  console.error("[seed] MONGODB_URI not set (checked env + client/.env.local)");
  process.exit(1);
}

const password =
  process.env.SEED_PASSWORD ||
  `Seed-${crypto.randomBytes(6).toString("hex")}a1`;
const generated = !process.env.SEED_PASSWORD;

const ACCOUNTS = [
  {
    key: "admin",
    email: "admin@example.com",
    name: "বিভাগীয় অ্যাডমিন",
    role: "admin",
    isApproved: true,
    extra: { department: "Social Work" },
  },
  {
    key: "teacher",
    email: "teacher@example.com",
    name: "পরীক্ষামূলক শিক্ষক",
    role: "teacher",
    isApproved: true,
    // designation triggers `role: "teacher"` in the create hook
    extra: { designation: "সহকারী অধ্যাপক", department: "Social Work" },
  },
];

const STUDENTS = [
  { n: 1, name: "পরীক্ষামূলক শিক্ষার্থী ১", year: "1st", section: "A", studentId: "SW-SEED-01", phone: "01700000001" },
  { n: 2, name: "পরীক্ষামূলক শিক্ষার্থী ২", year: "2nd", section: "B", studentId: "SW-SEED-02", phone: "01700000002" },
  { n: 3, name: "পরীক্ষামূলক শিক্ষার্থী ৩", year: "3rd", section: "A", studentId: "SW-SEED-03", phone: "01700000003" },
  { n: 4, name: "পরীক্ষামূলক শিক্ষার্থী ৪", year: "4th/final", section: "B", studentId: "SW-SEED-04", phone: "01700000004" },
];

async function main() {
  // Import the app's Better Auth instance (resolves better-auth from client/node_modules).
  const authUrl = pathToFileURL(resolve(repoRoot, "client", "src", "lib", "auth.js")).href;
  const { auth } = await import(authUrl);

  const { MongoClient } = await import("mongodb");

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db();

  const summary = [];

  const upsertAccount = async (account) => {
    const existing = await db.collection("users").findOne({ email: account.email });
    let userId = existing?._id ? String(existing._id) : null;

    if (!existing) {
      const res = await auth.api.signUpEmail({
        body: {
          email: account.email,
          password,
          name: account.name,
          ...account.extra,
        },
      });
      userId = String(res.user.id ?? res.user._id);
    }

    await db.collection("users").updateOne(
      { email: account.email },
      { $set: { role: account.role, isApproved: account.isApproved, isBlocked: false } }
    );

    summary.push({ email: account.email, role: account.role, created: !existing, id: userId });
  };

  for (const account of ACCOUNTS) await upsertAccount(account);

  for (const student of STUDENTS) {
    const email = `seed-student${student.n}@example.com`;
    const existing = await db.collection("users").findOne({ email });
    let userId = existing?._id ? String(existing._id) : null;
    if (!existing) {
      const res = await auth.api.signUpEmail({
        body: {
          email,
          password,
          name: student.name,
          year: student.year,
          section: student.section,
          studentId: student.studentId,
          phone: student.phone,
          department: "Social Work",
        },
      });
      userId = String(res.user.id ?? res.user._id);
    }
    await db.collection("users").updateOne(
      { email },
      { $set: { role: "student", isApproved: true, isBlocked: false } }
    );
    summary.push({ email, role: "student", created: !existing, id: userId });
  }

  await client.close();

  console.log("\n[seed] done\n");
  for (const row of summary) {
    console.log(`  ${row.created ? "created" : "exists "}  ${row.role.padEnd(9)} ${row.email}`);
  }
  console.log(`\n[seed] password: ${password}${generated ? "  (generated, save it)" : ""}`);
  console.log("[seed] local dev only — rotate/remove before any real deployment.\n");

  process.exit(0);
}

main().catch((error) => {
  console.error("[seed] failed:", error?.message || error);
  process.exit(1);
});
