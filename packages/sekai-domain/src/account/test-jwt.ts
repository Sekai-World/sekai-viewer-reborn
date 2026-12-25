import { base64Url } from "./oidc.js";

/** An unsigned JWT fixture with `claims` (these browser helpers never verify signatures). */
export const jwt = (claims: Record<string, unknown>): string =>
  `e30.${base64Url(new TextEncoder().encode(JSON.stringify(claims)))}.sig`;
