import { mkdirSync, renameSync } from "node:fs";
import { basename, join } from "node:path";
import { DATA_DIR } from "../config";

const TRASH_DIR = join(DATA_DIR, "trash");

export function moveToTrash(path: string) {
  mkdirSync(TRASH_DIR, { recursive: true });
  try {
    renameSync(path, join(TRASH_DIR, `${Date.now()}-${basename(path)}`));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}
