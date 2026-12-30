import { PUSH_API_KEY, SEKAI_API_BASE_URL } from "$app/env/private";
import { apiBase } from "@platform/sekai-domain/account/proxy";
import { pushProxy } from "@platform/sekai-domain/push/proxy";
export const { pushKey, forwardSubscription, enabled } = pushProxy(
  () => apiBase(SEKAI_API_BASE_URL),
  () => PUSH_API_KEY
);
