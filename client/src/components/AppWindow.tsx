import { useEffect, useState, type ComponentType } from "react";
import { drawingsQuery, tracksQuery } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import type { WindowId } from "@/lib/windowContext";

const FRESH_MS = 30_000;
const RELOAD_KEY = "windowReloadAt";
const RELOAD_COOLDOWN_MS = 60_000;

const importers: Record<WindowId, () => Promise<ComponentType>> = {
  music: () => import("./MusicPlayer").then((m) => m.MusicPlayer),
  info: () => import("./InfoWindow").then((m) => m.InfoWindow),
  chat: () => import("./ChatWindow").then((m) => m.ChatWindow),
  paint: () => import("./Paint").then((m) => m.Paint),
  drawings: () => import("./DrawingsViewer").then((m) => m.DrawingsViewer),
  clicker: () => import("./clicker/Clicker").then((m) => m.Clicker),
  settings: () => import("./Settings").then((m) => m.Settings),
  contact: () => import("./Contact").then((m) => m.Contact),
};

export const WINDOW_IDS = Object.keys(importers) as WindowId[];

const loaded = new Map<WindowId, ComponentType>();

async function load(id: WindowId): Promise<ComponentType> {
  const component = loaded.get(id) ?? (await importers[id]());
  loaded.set(id, component);
  return component;
}

const inUse = (queryKey: readonly unknown[]) =>
  Boolean(queryClient.getQueryCache().find({ queryKey })?.getObserversCount());

export function preloadWindow(id: WindowId) {
  load(id).catch(() => {});
  if (id === "music" && !inUse(tracksQuery.queryKey)) {
    void queryClient.prefetchQuery({ ...tracksQuery, staleTime: FRESH_MS });
  }
  const drawings = drawingsQuery("timestamp");
  if (id === "drawings" && !inUse(drawings.queryKey)) {
    void queryClient.prefetchQuery({ ...drawings, staleTime: FRESH_MS });
  }
}

export function preloadAllWindows(): () => void {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return () => {};
  const preload = () => WINDOW_IDS.forEach(preloadWindow);
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(preload, 200);
    return () => clearTimeout(timer);
  }
  const handle = requestIdleCallback(preload, { timeout: 1000 });
  return () => cancelIdleCallback(handle);
}

function reloadForNewVersion() {
  const last = Number(sessionStorage.getItem(RELOAD_KEY));
  if (Date.now() - last < RELOAD_COOLDOWN_MS) return;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
}

export function AppWindow({ id }: { id: WindowId }) {
  const [Content, setContent] = useState<ComponentType | undefined>(() => loaded.get(id));

  useEffect(() => {
    if (Content) return;
    let closed = false;
    load(id).then(
      (component) => {
        if (!closed) setContent(() => component);
      },
      () => {
        if (!closed) reloadForNewVersion();
      },
    );
    return () => {
      closed = true;
    };
  }, [id, Content]);

  return Content ? <Content /> : null;
}
