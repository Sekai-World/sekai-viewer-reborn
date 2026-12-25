import { accountResponse } from "#classic/server/supporter.js";
import type { RequestHandler } from "./$types";

const handle: RequestHandler = ({ fetch, request, params }) =>
  accountResponse(fetch, request, params.path);
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
