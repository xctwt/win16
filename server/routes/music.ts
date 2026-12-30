import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { parseFile } from "music-metadata";
import type { Track } from "@shared/types";
import { BUNDLED_MUSIC_DIR, MUSIC_DIR } from "../config";
import { moveToTrash } from "../lib/trash";
import { db, meta } from "../lib/db";
import { json } from "../lib/http";

const isMp3 = (file: string) => file.toLowerCase().endsWith(".mp3");

mkdirSync(MUSIC_DIR, { recursive: true });
if (!meta.get("imported:music")) {
  for (const file of readdirSync(BUNDLED_MUSIC_DIR).filter(isMp3)) {
    copyFileSync(join(BUNDLED_MUSIC_DIR, file), join(MUSIC_DIR, file));
  }
  meta.set("imported:music", new Date().toISOString());
}

const listDetails = db.query<{ file: string; title: string; artist: string }, []>(
  "SELECT file, title, artist FROM track_details",
);
const saveDetails = db.query(`
  INSERT INTO track_details (file, title, artist) VALUES ($file, $title, $artist)
  ON CONFLICT (file) DO UPDATE SET title = excluded.title, artist = excluded.artist
`);
const deleteDetails = db.query<void, [string]>("DELETE FROM track_details WHERE file = ?");

let cache: { mtimeMs: number; tracks: Track[] } | undefined;

const listFiles = async () => (await readdir(MUSIC_DIR)).filter(isMp3);

async function loadTracks(): Promise<Track[]> {
  const { mtimeMs } = await stat(MUSIC_DIR);
  if (cache?.mtimeMs === mtimeMs) return cache.tracks;

  const details = new Map(listDetails.all().map((d) => [d.file, d]));
  const tracks = await Promise.all(
    (await listFiles()).map(async (file): Promise<Track> => {
      const url = `/assets/music/${encodeURIComponent(file)}`;
      const edited = details.get(file);
      if (edited) return { title: edited.title, artist: edited.artist, url };
      const fallback = file.replace(/\.mp3$/i, "");
      try {
        const { common } = await parseFile(join(MUSIC_DIR, file), { duration: false, skipCovers: true });
        return { title: common.title || fallback, artist: common.artist || "Unknown Artist", url };
      } catch (err) {
        console.error(`Failed to read tags for ${file}:`, err);
        return { title: fallback, artist: "Unknown Artist", url };
      }
    }),
  );
  tracks.sort((a, b) => a.title.localeCompare(b.title));
  cache = { mtimeMs, tracks };
  return tracks;
}

function cleanFileName(name: string): string {
  const base = name.replace(/\.mp3$/i, "").replace(/[\\/:*?"<>|%#\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim();
  return base.replace(/^[.\s]+/, "").slice(0, 60).trim() || "track";
}

export async function addTrack(name: string, req: Request): Promise<string | null> {
  if (!isMp3(name)) return "Only .mp3 files are supported";
  const partial = join(MUSIC_DIR, `${crypto.randomUUID()}.part`);
  try {
    const writer = Bun.file(partial).writer();
    try {
      for await (const chunk of req.body ?? []) {
        writer.write(chunk);
        await writer.flush();
      }
    } finally {
      await writer.end();
    }
    const start = await Bun.file(partial).slice(0, 3).bytes();
    const hasTag = start[0] === 0x49 && start[1] === 0x44 && start[2] === 0x33;
    const hasFrame = start[0] === 0xff && (start[1] & 0xe0) === 0xe0;
    if (!hasTag && !hasFrame) return "That file isn't an MP3";

    const taken = new Set((await listFiles()).map((f) => f.toLowerCase()));
    const base = cleanFileName(name);
    let file = `${base}.mp3`;
    for (let n = 2; taken.has(file.toLowerCase()); n++) file = `${base} (${n}).mp3`;
    await rename(partial, join(MUSIC_DIR, file));
    cache = undefined;
    return null;
  } finally {
    await rm(partial, { force: true });
  }
}

export async function editTrack(file: string, details: { title: string; artist: string }): Promise<boolean> {
  if (!(await listFiles()).includes(file)) return false;
  saveDetails.run({ file, ...details });
  cache = undefined;
  return true;
}

export async function deleteTrack(file: string): Promise<boolean> {
  if (!(await listFiles()).includes(file)) return false;
  moveToTrash(join(MUSIC_DIR, file));
  deleteDetails.run(file);
  cache = undefined;
  return true;
}

export const musicRoutes = {
  "/api/tracks": { GET: async () => json(await loadTracks()) },
};
