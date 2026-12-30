import { PUSH_API_KEY } from "$app/env/private";
import { pushProxy } from "@platform/sekai-domain/push/proxy";
import { sekaiApiBase } from "./sekai-api.js";
export const { pushKey, forwardSubscription } = pushProxy(sekaiApiBase, () => PUSH_API_KEY);
