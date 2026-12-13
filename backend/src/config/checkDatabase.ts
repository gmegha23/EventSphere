import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "./database.ts";

try {
  const connection = await connectDatabase();
  const result = await connection.db?.admin().command({ ping: 1 });
  if (result?.ok !== 1) throw new Error("MongoDB ping did not return ok: 1");
  console.log(`MongoDB connection successful (${connection.host}:${connection.port}/${connection.name})`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}