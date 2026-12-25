import { supporterProxy } from "@platform/sekai-domain/account/proxy";
import { sekaiApiBase } from "./sekai-api.js";
export { MAX_SUPPORTER_BODY_BYTES } from "@platform/sekai-domain/account/proxy";
export const forwardSupporter = supporterProxy(sekaiApiBase);
