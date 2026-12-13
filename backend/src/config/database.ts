import mongoose, { type Connection } from "mongoose";

let intentionalDisconnect = false;
mongoose.connection.on("connected", () => { intentionalDisconnect = false; });
mongoose.connection.on("disconnected", () => {
  if (!intentionalDisconnect) console.warn("MongoDB connection was lost; Mongoose will attempt to reconnect.");
});
mongoose.connection.on("error", (error) => console.error("MongoDB connection error:", error.message));

function databaseUri(): string {
  const value = process.env.MONGODB_URI;
  if (!value) throw new Error("MONGODB_URI is required to connect to MongoDB");
  return value;
}

export async function connectDatabase(): Promise<Connection> {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (mongoose.connection.readyState === 2) return mongoose.connection.asPromise();
  try {
    await mongoose.connect(databaseUri(), {
      serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS ?? 10000),
      maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE ?? 10),
      autoIndex: process.env.NODE_ENV !== "production",
    });
    return mongoose.connection;
  } catch (error) {
    await disconnectDatabase().catch(() => undefined);
    throw new Error("Could not connect to MongoDB. Check MONGODB_URI and confirm the server is reachable.", { cause: error });
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 0) return;
  intentionalDisconnect = true;
  try {
    await mongoose.disconnect();
  } finally {
    intentionalDisconnect = false;
  }
}

export const databaseConnection = mongoose.connection;