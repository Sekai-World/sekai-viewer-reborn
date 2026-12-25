import { publicSupport } from "#classic/server/supporter.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ fetch }) => publicSupport(fetch, "supporters");
