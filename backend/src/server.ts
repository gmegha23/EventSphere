import "dotenv/config";
import { createApp } from "./app.ts";
import { connectDatabase, disconnectDatabase } from "./config/database.ts";
import { validateJwtConfig } from "./utils/jwt.ts";

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a valid TCP port");

async function start() {
  validateJwtConfig();
  await connectDatabase();
  const app = createApp();
  const server = app.listen(port, () => console.log(`EventSphere API listening on http://localhost:${port}`));
  const shutdown = () => server.close(() => { void disconnectDatabase().finally(() => process.exit(0)); });
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
