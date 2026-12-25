// sekai-api (SEKAI_API_BASE_URL): event rankings and site data such as the supporters.
import { SEKAI_API_BASE_URL } from "$app/env/private";
import { apiBase } from "@platform/sekai-domain/account/proxy";
export { payloadOf } from "@platform/sekai-domain/account/proxy";
export const sekaiApiBase = (): string | null => apiBase(SEKAI_API_BASE_URL);
