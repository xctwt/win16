import type { Server } from "bun";
import type { z } from "zod";

export interface SocketData {
  ip: string;
}

export type AppServer = Server<SocketData>;

export const json = (data: unknown, status = 200) => Response.json(data, { status });

export const fail = (status: number, error: string) => Response.json({ error }, { status });

const MAX_JSON_BYTES = 12 * 1024 * 1024;

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export function clientIp(req: Request, server: AppServer): string {
  const peer = server.requestIP(req)?.address ?? "unknown";
  return (LOOPBACK.has(peer) && req.headers.get("x-real-ip")) || peer;
}

export async function parseJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S> | null> {
  if (Number(req.headers.get("content-length")) > MAX_JSON_BYTES) return null;
  const body = await req.json().catch(() => undefined);
  const result = schema.safeParse(body);
  return result.success ? result.data : null;
}

export const sha256 = (input: string) => new Bun.CryptoHasher("sha256").update(input).digest("hex");
