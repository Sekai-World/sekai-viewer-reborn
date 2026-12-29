import { error } from "@sveltejs/kit";
import { queryForMusicFile } from "#classic/music-download.js";
import { GET as download } from "../+server.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = (event) => {
  const { file } = event.params;
  const query = queryForMusicFile(file);
  if (!query || event.url.search || !event.url.pathname.endsWith(`/${file}`)) {
    error(404, "Not found");
  }
  // Adapt to the original handler internally, keeping the file URL at the edge.
  const url = new URL(event.url);
  url.search = query;
  return download({ ...event, url, route: { id: "/(classic)/music/[region]/[id]/download" } });
};
