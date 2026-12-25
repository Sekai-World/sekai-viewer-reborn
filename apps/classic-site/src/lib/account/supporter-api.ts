import {
  accountRequest as createAccountRequest,
  readAnswer,
  SupporterError,
  supporterApi as createSupporterApi,
  type CodeSite,
  type SupporterApi
} from "@platform/sekai-domain/account/supporter-api";
import { withBase } from "#classic/paths.js";

export { readAnswer, SupporterError, type CodeSite, type SupporterApi };

/** Makes authenticated account requests under Classic's configured base path. */
export const accountRequest = (fetch: typeof globalThis.fetch) =>
  createAccountRequest(fetch, withBase("/api"));

/** Makes supporter requests under Classic's configured base path. */
export const supporterApi = (fetch: typeof globalThis.fetch): SupporterApi =>
  createSupporterApi(fetch, withBase("/api"));
