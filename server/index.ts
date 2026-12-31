import { startAdminServer } from "./admin/server";
import { startServer } from "./app";
import { ADMIN_PORT, HOST, PORT } from "./config";
import { db } from "./lib/db";

const server = startServer({ port: PORT, hostname: HOST });
console.log(`win16 listening on http://${server.hostname}:${server.port}`);
const adminServer = startAdminServer(ADMIN_PORT);
console.log(`admin page on http://localhost:${adminServer.port} (this machine only)`);

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down...`);
  await Promise.all([server.stop(true), adminServer.stop(true)]);
  db.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
