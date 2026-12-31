import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Drawing, Message, Score, Track } from "@shared/types";
import { dir, legacy, startTestServer } from "./server";

const DATA_DIR = join(dir, "data");
legacy("data/scores.json", {
  currentSeason: 2,
  seasons: { "1": [{ name: "one", score: 5 }, { name: "two", score: 3 }], "2": [] },
});

let base: string;
let stop: () => Promise<void>;
let admin: string;

const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const raw = body instanceof Uint8Array;
  const isAdmin = path.startsWith("/admin");
  const res = await fetch(isAdmin ? admin + path.slice("/admin".length) : base + path, {
    method,
    headers: { "Content-Type": raw ? "audio/mpeg" : "application/json", "X-Win16-Admin": "1", ...headers },
    body: body === undefined ? undefined : raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const tracks = async () => (await call("GET", "/api/tracks")).body as Track[];
const mp3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0]);

beforeAll(async () => {
  ({ base, adminBase: admin, stop } = await startTestServer());
});
afterAll(() => stop());

const changes: [string, string][] = [
  ["POST", "/api/tracks?name=a.mp3"],
  ["PATCH", "/api/tracks/a.mp3"],
  ["DELETE", "/api/tracks/a.mp3"],
  ["PATCH", "/api/drawings/1"],
  ["DELETE", "/api/drawings/1"],
  ["PATCH", "/api/messages/1"],
  ["DELETE", "/api/messages/1"],
  ["DELETE", "/api/messages"],
  ["PATCH", "/api/scores"],
  ["DELETE", "/api/scores"],
];

test("the public site has no admin routes or page", async () => {
  for (const [method, path] of changes) {
    const res = await fetch(base + path, { method, headers: { Host: "localhost", "X-Win16-Admin": "1" } });
    expect([method, path, res.status]).toEqual([method, path, 404]);
  }
  const page = await fetch(`${base}/admin`);
  expect(await page.text()).not.toContain("win16 admin");
});

test("the admin server refuses other hosts and other websites", async () => {
  const status = async (headers: Record<string, string>, method = "DELETE", path = "/api/messages") =>
    (await fetch(admin + path, { method, headers })).status;
  for (const [method, path] of changes) expect(await status({}, method, path)).toBe(403);
  expect(await status({ Host: "muni.gay", "X-Win16-Admin": "1" })).toBe(403);
  expect(await status({ Host: "muni.gay" }, "GET", "/")).toBe(403);
  expect(await status({ Origin: "https://evil.example", "Access-Control-Request-Headers": "x-win16-admin" }, "OPTIONS")).not.toBe(200);
  expect(await status({}, "GET", "/")).toBe(200);
});

test("music: upload, play, rename and delete", async () => {
  const before = (await tracks()).length;
  expect(before).toBeGreaterThan(0);
  expect((await call("POST", "/admin/api/tracks?name=x.mp3", new Uint8Array([1, 2, 3, 4]))).status).toBe(400);
  expect((await call("POST", "/admin/api/tracks?name=x.html", mp3)).status).toBe(400);

  const upload = `/admin/api/tracks?name=${encodeURIComponent("../../evil %41 #1.mp3")}`;
  expect((await call("POST", upload, mp3)).status).toBe(200);
  expect((await call("POST", upload, mp3)).status).toBe(200);
  expect(readdirSync(join(DATA_DIR, "music")).filter((f) => f.includes("evil")).sort()).toEqual([
    "evil 41 1 (2).mp3",
    "evil 41 1.mp3",
  ]);
  expect(readdirSync(join(DATA_DIR, "music")).some((f) => f.endsWith(".part"))).toBe(false);

  const added = (await tracks()).find((t) => t.url.endsWith("evil%2041%201.mp3"))!;
  const file = await fetch(base + added.url, { headers: { Range: "bytes=0-2" } });
  expect([file.status, await file.text()]).toEqual([206, "ID3"]);

  const path = `/admin/api/tracks/${added.url.split("/").pop()}`;
  expect((await call("PATCH", path, { title: "New title", artist: "Me" })).status).toBe(200);
  expect(await tracks()).toContainEqual({ title: "New title", artist: "Me", url: added.url });
  expect((await call("DELETE", path)).status).toBe(200);
  expect((await fetch(base + added.url)).status).toBe(404);
  expect(await tracks()).toHaveLength(before + 1);
  expect(readdirSync(join(DATA_DIR, "trash")).some((f) => f.endsWith("evil 41 1.mp3"))).toBe(true);
  expect((await call("DELETE", `/admin/api/tracks/${encodeURIComponent("../win16.db")}`)).status).toBe(404);
  expect(existsSync(join(DATA_DIR, "win16.db"))).toBe(true);
});

test("gallery: rename and delete", async () => {
  const image =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const drawing = (await call("POST", "/api/drawings", { name: "x", image })).body as Drawing;
  const path = `/admin/api/drawings/${drawing.id}`;
  expect((await call("PATCH", path, { name: "cat", author: "me" })).status).toBe(200);
  expect((await call("GET", "/api/drawings")).body).toContainEqual({ ...drawing, name: "cat", author: "me" });
  expect((await call("DELETE", path)).status).toBe(200);
  expect(((await call("GET", "/api/drawings")).body as Drawing[]).some((d) => d.id === drawing.id)).toBe(false);
  expect((await fetch(base + drawing.imageData)).status).toBe(404);
  expect((await call("DELETE", path)).status).toBe(404);
});

test("scores: edit, avoid name clashes and delete", async () => {
  const list = async () => (await call("GET", "/api/scores?season=1")).body as Score[];
  const edit = { season: 1, name: "one", newName: "uno", score: 7, prestige: 2 };
  expect((await call("PATCH", "/admin/api/scores", { ...edit, newName: "two" })).status).toBe(409);
  expect((await call("PATCH", "/admin/api/scores", edit)).status).toBe(200);
  expect((await list())[0]).toMatchObject({ name: "uno", score: 7, prestige: 2, color: "gray-300" });
  expect((await call("DELETE", "/admin/api/scores", { season: 1, name: "uno" })).status).toBe(200);
  expect((await list()).map((s) => s.name)).toEqual(["two"]);
});

test("chat: edits reach open windows, and clearing works", async () => {
  const { message } = (await call("POST", "/api/messages", { nickname: "n", content: "bad" })).body as { message: Message };
  const ws = new WebSocket(`${base.replace("http", "ws")}/ws/chat`);
  const events: { type: string; messages?: Message[] }[] = [];
  ws.onmessage = (e) => events.push(JSON.parse(String(e.data)));
  await new Promise((r) => (ws.onopen = r));
  expect((await call("PATCH", `/admin/api/messages/${message.id}`, { nickname: "n", content: "good" })).status).toBe(200);
  await Bun.sleep(50);
  expect(events.at(-1)?.messages?.at(-1)?.content).toBe("good");
  expect((await call("DELETE", `/admin/api/messages/${message.id}`)).status).toBe(200);
  expect((await call("DELETE", "/admin/api/messages")).status).toBe(200);
  await Bun.sleep(50);
  expect(events.at(-1)?.messages).toEqual([]);
  ws.close();
});

test("visitors are rate limited and can't pose as the system", async () => {
  const say = (nickname: string, ip: string) =>
    call("POST", "/api/messages", { nickname, content: "x" }, { "X-Real-IP": ip });
  expect((await say(" System ", "10.1.1.1")).status).toBe(400);
  const statuses = [];
  for (let i = 0; i < 9; i++) statuses.push((await say("n", "10.1.1.2")).status);
  expect(statuses).toEqual([...Array(8).fill(200), 429]);
  expect((await say("n", "10.1.1.3")).status).toBe(200);
});
