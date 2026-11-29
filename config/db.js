import mongoose from "mongoose";

const CONNECTION_STATES = [
  "disconnected",
  "connected",
  "connecting",
  "disconnecting",
  "uninitialized",
];

export function getDbState() {
  const index = mongoose.connection.readyState;
  return CONNECTION_STATES[index] ?? "unknown";
}

export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  mongoose.connection.on("error", (err) => {
    console.error(`[mongo] error: ${err.message}`);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[mongo] disconnected");
  });

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  const { host, name } = mongoose.connection;
  console.log(`[mongo] connected to ${host}/${name}`);

  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close(false);
  console.log("[mongo] connection closed");
}