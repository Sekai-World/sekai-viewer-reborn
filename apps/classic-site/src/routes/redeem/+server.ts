import { redirect } from "@sveltejs/kit";
import { withBase } from "#classic/paths.js";
import type { RequestHandler } from "./$types";

// Ticket emails link to /redeem. Classic keeps the code field in Settings.
export const GET: RequestHandler = () => redirect(307, `${withBase("/settings")}#my-support`);
