import mongoose from "mongoose";

const port = Number(process.env.MONGODB_LOCAL_PORT ?? 27018);
const connection = await mongoose.createConnection(`mongodb://127.0.0.1:${port}/admin?directConnection=true`, { serverSelectionTimeoutMS: 10000 }).asPromise();
try {
  try {
    await connection.db!.admin().command({ replSetGetStatus: 1 });
    console.log("Local MongoDB replica set is already initialized");
  } catch (error) {
    const mongoError = error as { code?: number; codeName?: string };
    if (mongoError.code !== 94 && mongoError.codeName !== "NotYetInitialized") throw error;
    await connection.db!.admin().command({ replSetInitiate: { _id: "eventsphere-rs", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    console.log("Initialized local MongoDB replica set eventsphere-rs; allow a few seconds for primary election");
  }
} finally {
  await connection.close();
}