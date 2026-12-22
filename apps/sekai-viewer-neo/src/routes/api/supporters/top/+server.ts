import { json } from "@sveltejs/kit";
import { loadSupporters } from "#lib/server/supporters.js";
import { topSupporters } from "#lib/supporters.js";
import type { RequestHandler } from "./$types";

/** The top level's people, for Special thanks in Settings. */
export const GET: RequestHandler = async ({ setHeaders }) => {
  const people = topSupporters(await loadSupporters());
  setHeaders({ "cache-control": "public, max-age=600" });
  return json({ people });
};
