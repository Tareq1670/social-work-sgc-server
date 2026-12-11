import "dotenv/config";
import net from "node:net";
import express from "express";
import cors from "cors";
import compression from "compression";
import { connectDB, disconnectDB, getDbState } from "./config/db.js";
import { CLIENT_URL } from "./config/clientUrl.js";
import noticeRoutes from "./routes/noticeRoutes.js";
import blogRoutes from "./routes/blogRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import statsRoutes from "./routes/statsRoutes.js";
import assignmentRoutes from "./routes/assignmentRoutes.js";
import routineRoutes from "./routes/routineRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import departmentInfoRoutes from "./routes/departmentInfoRoutes.js";
import facultyRoutes from "./routes/facultyRoutes.js";
import heroRoutes from "./routes/heroRoutes.js";
import moderatorSettingsRoutes from "./routes/moderatorSettingsRoutes.js";
import commentRoutes from "./routes/commentRoutes.js";
import reactionRoutes from "./routes/reactionRoutes.js";

const app = express();

const PORT = Number(process.env.PORT) || 5000;
// Render requires an explicit wildcard bind; Node's implicit bind is IPv6-only
// in some environments. HOST can override it if a platform needs a specific IP.
const HOST = process.env.HOST || "0.0.0.0";

// Render terminates TLS before the request reaches Express, so trust exactly
// one proxy hop. This keeps express-rate-limit keyed on the real client IP.
app.set("trust proxy", 1);

// Reject unexpected browser origins instead of blindly reflecting them.
// Requests without an Origin header (curl, server-to-server, health checks)
// stay allowed. CORS_ORIGINS is an optional comma-separated extra allowlist
// for local/preview origins; CLIENT_URL remains the single JWKS origin.
const allowedOrigins = new Set(
  [
    CLIENT_URL,
    ...(process.env.CORS_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  ].map((origin) => origin.replace(/\/+$/, ""))
);

// Compress JSON/bodies (gzip/deflate/br when supported) before they leave the
// process; harmless for tiny health responses, meaningful for list payloads.
app.use(compression());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ""))) {
        return callback(null, true);
      }
      const error = new Error(`Origin ${origin} is not allowed by CORS`);
      error.status = 403;
      return callback(error);
    },
    credentials: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
    maxAge: 600,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (_req, res) => {
  const db = getDbState();
  const ready = db === "connected";
  // Render's health check should notice a lost database connection instead of
  // reporting a healthy service forever. The payload shape is unchanged.
  res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "degraded",
    db,
    uptime: process.uptime(),
  });
});

// Friendly root so opening http://localhost:PORT directly shows what the
// server is instead of a bare 404.
app.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "Sakhipur Govt. College — Social Work Dept. API",
    health: "/api/health",
    endpoints: [
      "/api/notices",
      "/api/blogs",
      "/api/users",
      "/api/stats",
      "/api/assignments",
      "/api/routines",
      "/api/reports",
      "/api/department-info",
      "/api/faculty",
      "/api/hero",
      "/api/moderator",
    ],
  });
});

app.use("/api/notices", noticeRoutes);
app.use("/api/blogs", blogRoutes);
app.use("/api/users", userRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/routines", routineRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/department-info", departmentInfoRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/hero", heroRoutes);
app.use("/api/moderator", moderatorSettingsRoutes);
// Comment and reaction routes define full paths ("/blogs/:blogId/...",
// "/comments/:id"), so they mount at /api rather than a single prefix.
app.use("/api", commentRoutes);
app.use("/api", reactionRoutes);

// Unknown paths: spare the browser's favicon probe (it is not an error), then
// answer 404 with the missing method + path so misconfigurations are obvious.
app.use((req, res) => {
  if (req.path === "/favicon.ico") {
    return res.status(204).end();
  }
  res.status(404).json({
    success: false,
    message: `পাওয়া যায়নি: ${req.method} ${req.path}`,
  });
});

app.use((err, _req, res, _next) => {
  console.error("[error]", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "সার্ভার ত্রুটি",
  });
});

// On Windows a second `listen()` can "succeed" without owning the port, leaving
// a process that is alive but serves nothing — browsers then report
// "Failed to fetch" for every API call. Refuse to start in that case.
function portInUse(port, host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(600, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

// The server binds the IPv6 wildcard, so check both loopback families.
async function alreadyServing(port) {
  if (await portInUse(port, "127.0.0.1")) return true;
  return portInUse(port, "::1");
}

async function start() {
  if (await alreadyServing(PORT)) {
    // Re-check once: after a nodemon restart the old process may still be
    // shutting down while this one boots.
    await new Promise((resolve) => setTimeout(resolve, 700));
    if (await alreadyServing(PORT)) {
      console.error(
        `[startup] port ${PORT} is already served by another instance. ` +
          `Stop it first, or start with a different PORT.`
      );
      process.exitCode = 1;
      return;
    }
  }

  try {
    await connectDB();
  } catch (err) {
    console.error(`[startup] database unavailable: ${err.message}`);
    process.exit(1);
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Server running on ${HOST}:${PORT}`);
  });

  server.on("error", (err) => {
    console.error(`[startup] server error: ${err.message}`);
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`\n[shutdown] ${signal} received`);
    // Never hang past Render's SIGTERM grace period if a connection lingers.
    const forceExit = setTimeout(() => {
      console.error("[shutdown] timed out waiting for connections to close");
      process.exit(1);
    }, 10_000);
    forceExit.unref();
    server.close(async () => {
      await disconnectDB();
      clearTimeout(forceExit);
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((err) => {
  console.error(`[startup] fatal: ${err.message}`);
  process.exit(1);
});