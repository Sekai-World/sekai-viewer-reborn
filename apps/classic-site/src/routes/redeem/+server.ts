import { redirect } from "@sveltejs/kit";
import { withBase } from "#classic/paths.js";
import type { RequestHandler } from "./$types";

// Ticket emails link to /redeem. The code field lives in the user center.
export const GET: RequestHandler = () => redirect(307, `${withBase("/user")}#my-support`);
