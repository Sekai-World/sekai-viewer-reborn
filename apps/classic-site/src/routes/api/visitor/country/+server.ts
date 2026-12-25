import { noStore } from "@platform/sekai-domain/account/proxy";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ request }) => {
  const country = request.headers.get("cf-ipcountry")?.toUpperCase() ?? "";
  return Response.json(
    { country: /^[A-Z]{2}$/.test(country) ? country : null },
    { headers: noStore }
  );
};
