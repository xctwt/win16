import { queryOptions } from "@tanstack/react-query";
import type { Drawing, Track } from "@shared/types";

export type DrawingSort = "timestamp" | "score";

async function getJson<T>(url: string, error: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(error);
  return response.json();
}

export const tracksQuery = queryOptions({
  queryKey: ["tracks"],
  queryFn: () => getJson<Track[]>("/api/tracks", "Failed to load tracks"),
});

export const drawingsQuery = (sortBy: DrawingSort) =>
  queryOptions({
    queryKey: ["/api/drawings", sortBy],
    queryFn: () => getJson<Drawing[]>(`/api/drawings?sortBy=${sortBy}`, "Failed to fetch drawings"),
  });
