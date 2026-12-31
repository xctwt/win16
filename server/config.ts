import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

export const PORT = Number(process.env.PORT ?? 5000);
export const ADMIN_PORT = Number(process.env.ADMIN_PORT ?? 5001);
export const HOST = process.env.HOST ?? "127.0.0.1";

export const DATA_DIR = process.env.DATA_DIR ?? join(ROOT, "data");
export const UPLOADS_DIR = process.env.UPLOADS_DIR ?? join(ROOT, "uploads");
export const DIST_DIR = join(ROOT, "dist/public");
export const PUBLIC_DIR = join(ROOT, "client/public");
export const BUNDLED_MUSIC_DIR = join(PUBLIC_DIR, "assets/music");
export const MUSIC_DIR = join(DATA_DIR, "music");

export const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
