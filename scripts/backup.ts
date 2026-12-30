import { Database } from "bun:sqlite";
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR, UPLOADS_DIR } from "../server/config";

const KEEP = 14;
const root = process.argv[2];
if (!root) throw new Error("Usage: bun scripts/backup.ts <backup folder>");

const name = new Date().toISOString().slice(0, 10);
const partial = join(root, `${name}.partial`);
const target = join(root, name);
rmSync(partial, { recursive: true, force: true });
mkdirSync(partial, { recursive: true, mode: 0o700 });

const db = new Database(join(DATA_DIR, "win16.db"), { readwrite: true, create: false });
db.run("PRAGMA busy_timeout = 5000");
db.run("VACUUM INTO ?", [join(partial, "win16.db")]);
db.close();

const copy = new Database(join(partial, "win16.db"), { readonly: true });
const check = copy.query<{ integrity_check: string }, []>("PRAGMA integrity_check").get();
copy.close();
if (check?.integrity_check !== "ok") throw new Error("The backup failed its integrity check");
if (existsSync(UPLOADS_DIR)) cpSync(UPLOADS_DIR, join(partial, "uploads"), { recursive: true });

rmSync(target, { recursive: true, force: true });
renameSync(partial, target);
const backups = readdirSync(root).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort();
for (const old of backups.slice(0, -KEEP)) rmSync(join(root, old), { recursive: true });
console.log(`Backed up to ${target}`);
