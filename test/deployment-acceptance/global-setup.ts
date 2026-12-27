import { readAcceptanceConfig } from "./config.js";

/** Validate every destination and credential field before Playwright starts a browser. */
export default function globalSetup(): void {
  readAcceptanceConfig();
}
