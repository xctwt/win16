import { join } from "node:path";
import { fail, type AppServer } from "../lib/http";
import { adminRoutes } from "./routes";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const PAGE = join(import.meta.dir, "page.html");

type Handler = (req: any, server: AppServer) => Response | Promise<Response>;

const isLocal = (req: Request) => LOCAL_HOSTS.has((req.headers.get("host") ?? "").replace(/:\d+$/, ""));

const guard = (handler: Handler): Handler => (req, server) =>
  isLocal(req) && req.headers.get("x-win16-admin") === "1" ? handler(req, server) : fail(403, "Forbidden");

const guardedRoutes = Object.fromEntries(
  Object.entries(adminRoutes).map(([path, methods]) => [
    path,
    Object.fromEntries(Object.entries(methods).map(([method, handler]) => [method, guard(handler as Handler)])),
  ]),
);

export function startAdminServer(port: number): AppServer {
  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    maxRequestBodySize: 200 * 1024 * 1024,
    idleTimeout: 120,
    routes: guardedRoutes,
    fetch: (req) => {
      if (!isLocal(req)) return fail(403, "Forbidden");
      if (new URL(req.url).pathname !== "/") return fail(404, "Not found");
      return new Response(Bun.file(PAGE), {
        headers: { "Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff" },
      });
    },
    error(err) {
      console.error(err);
      return fail(500, "Internal Server Error");
    },
  }) as AppServer;
}
