import { basename, join } from "node:path";
import { z } from "zod";
import type { BunRequest } from "bun";
import { UPLOADS_DIR } from "../config";
import { db } from "../lib/db";
import { fail, json, parseJson } from "../lib/http";
import { moveToTrash } from "../lib/trash";
import { chatRoutes, resyncChat } from "../routes/chat";
import { drawingRoutes } from "../routes/drawings";
import { addTrack, deleteTrack, editTrack, musicRoutes } from "../routes/music";
import { scoreColor, scoreRoutes } from "../routes/scores";
import { serveStatic } from "../static";

const text = (max: number) => z.string().trim().min(1).max(max);
const ok = () => json({ success: true });

const trackSchema = z.object({ title: text(200), artist: text(200) });
const drawingSchema = z.object({ name: text(100), author: text(100) });
const messageSchema = z.object({ nickname: text(50), content: text(2000) });
const scoreKeySchema = z.object({ season: z.number().int().min(1), name: z.string().max(1000) });
const scoreSchema = scoreKeySchema.extend({
  newName: text(50),
  score: z.number().min(0),
  prestige: z.number().int().min(0).max(1000),
});

const updateDrawing = db.query("UPDATE drawings SET name = $name, author = $author WHERE id = $id");
const drawingImage = db.query<{ image_data: string }, [number]>("SELECT image_data FROM drawings WHERE id = ?");
const deleteDrawing = db.query<void, [number]>("DELETE FROM drawings WHERE id = ?");
const deleteVotes = db.query<void, [number]>("DELETE FROM votes WHERE drawing_id = ?");
const updateMessage = db.query("UPDATE messages SET nickname = $nickname, content = $content WHERE id = $id");
const deleteMessage = db.query<void, [number]>("DELETE FROM messages WHERE id = ?");
const findScore = db.query<{ found: number }, [number, string]>(
  "SELECT 1 AS found FROM scores WHERE season = ? AND name = ?",
);
const updateScore = db.query(`
  UPDATE scores SET name = $newName, score = $score, prestige = $prestige, color = $color
  WHERE season = $season AND name = $name
`);
const deleteScore = db.query<void, [number, string]>("DELETE FROM scores WHERE season = ? AND name = ?");

type IdRequest = BunRequest<"/api/:id">;
type FileRequest = BunRequest<"/api/:file">;

export const adminRoutes = {
  "/api/seasons": { GET: scoreRoutes["/api/seasons"].GET },
  "/uploads/*": { GET: serveStatic },

  "/api/tracks": {
    GET: musicRoutes["/api/tracks"].GET,
    POST: async (req: BunRequest) => {
      const error = await addTrack(new URL(req.url).searchParams.get("name") ?? "", req);
      return error ? fail(400, error) : ok();
    },
  },
  "/api/tracks/:file": {
    PATCH: async (req: FileRequest) => {
      const body = await parseJson(req, trackSchema);
      if (!body) return fail(400, "Title and artist are required");
      return (await editTrack(req.params.file, body)) ? ok() : fail(404, "Track not found");
    },
    DELETE: async (req: FileRequest) =>
      (await deleteTrack(req.params.file)) ? ok() : fail(404, "Track not found"),
  },

  "/api/drawings": { GET: drawingRoutes["/api/drawings"].GET },
  "/api/drawings/:id": {
    PATCH: async (req: IdRequest) => {
      const body = await parseJson(req, drawingSchema);
      if (!body) return fail(400, "Name and author are required");
      return updateDrawing.run({ id: Number(req.params.id), ...body }).changes ? ok() : fail(404, "Drawing not found");
    },
    DELETE: (req: IdRequest) => {
      const id = Number(req.params.id);
      const drawing = drawingImage.get(id);
      if (!drawing) return fail(404, "Drawing not found");
      moveToTrash(join(UPLOADS_DIR, basename(drawing.image_data)));
      db.transaction(() => {
        deleteVotes.run(id);
        deleteDrawing.run(id);
      })();
      return ok();
    },
  },

  "/api/messages": {
    GET: chatRoutes["/api/messages"].GET,
    DELETE: () => {
      db.run("DELETE FROM messages");
      resyncChat();
      return ok();
    },
  },
  "/api/messages/:id": {
    PATCH: async (req: IdRequest) => {
      const body = await parseJson(req, messageSchema);
      if (!body) return fail(400, "Nickname and message are required");
      if (!updateMessage.run({ id: Number(req.params.id), ...body }).changes) return fail(404, "Message not found");
      resyncChat();
      return ok();
    },
    DELETE: (req: IdRequest) => {
      if (!deleteMessage.run(Number(req.params.id)).changes) return fail(404, "Message not found");
      resyncChat();
      return ok();
    },
  },

  "/api/scores": {
    GET: scoreRoutes["/api/scores"].GET,
    PATCH: async (req: BunRequest) => {
      const body = await parseJson(req, scoreSchema);
      if (!body) return fail(400, "Enter a name, a score and a prestige level");
      if (!findScore.get(body.season, body.name)) return fail(404, "Score not found");
      if (body.newName !== body.name && findScore.get(body.season, body.newName)) {
        return fail(409, "That name is already on this leaderboard");
      }
      updateScore.run({ ...body, color: scoreColor(body.prestige) });
      return ok();
    },
    DELETE: async (req: BunRequest) => {
      const body = await parseJson(req, scoreKeySchema);
      if (!body) return fail(400, "Invalid score");
      return deleteScore.run(body.season, body.name).changes ? ok() : fail(404, "Score not found");
    },
  },
};
