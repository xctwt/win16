import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const dir = mkdtempSync(join(tmpdir(), "win16-test-"));
process.env.DATA_DIR = join(dir, "data");
process.env.UPLOADS_DIR = join(dir, "uploads");
process.env.DISCORD_WEBHOOK_URL = "";

export function legacy(path: string, data: unknown) {
  const full = join(dir, path);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, JSON.stringify(data));
}

export async function startTestServer() {
  const { startServer } = await import("../server/app");
  const server = startServer({ port: 0, hostname: "127.0.0.1" });
  const { startAdminServer } = await import("../server/admin/server");
  const admin = startAdminServer(0);
  return {
    server,
    adminBase: `http://127.0.0.1:${admin.port}`,
    base: `http://127.0.0.1:${server.port}`,
    stop: async () => {
      await Promise.all([server.stop(true), admin.stop(true)]);
      (await import("../server/lib/db")).db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
