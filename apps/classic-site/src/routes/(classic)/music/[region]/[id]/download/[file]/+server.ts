import { download } from "#classic/server/music-download.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = download;
