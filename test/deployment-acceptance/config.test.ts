import { describe, expect, it } from "vitest";
import { ACCEPTANCE_USER_KEYS, readAcceptanceConfig } from "./config.js";

const users = JSON.stringify(
  Object.fromEntries(
    ACCEPTANCE_USER_KEYS.map((role) => [
      role,
      { username: `sv-acceptance-${role}`, password: `offline-password-${role}` }
    ])
  )
);

const validEnvironment = (): Record<string, string> => ({
  CLASSIC_BASE_URL: "https://classic-site-test.tailb18840.ts.net/",
  NEO_BASE_URL: "https://neo-site-test.tailb18840.ts.net/",
  OIDC_ISSUER_URL: "https://keycloak-test.dna.moe/realms/sekai-viewer",
  ACCEPTANCE_OIDC_CLIENT_ID: "sekai-viewer-test",
  ACCEPTANCE_USERS_JSON: users,
  ACCEPTANCE_TICKET_CODE: "0123456789ABCDEF",
  ACCEPTANCE_POLL_ID: "00000000-0000-4000-8000-000000000001"
});

describe("deployed acceptance config", () => {
  it("accepts only the fixed Test FQDNs and exact role identities", () => {
    const config = readAcceptanceConfig(validEnvironment());
    expect(config.classic.hostname).toBe("classic-site-test.tailb18840.ts.net");
    expect(config.neo.hostname).toBe("neo-site-test.tailb18840.ts.net");
    expect(config.oidcIssuer.hostname).toBe("keycloak-test.dna.moe");
    expect(config.oidcClientId).toBe("sekai-viewer-test");
  });

  it.each(["keycloak-test.tailb18840.ts.net", "keycloak-test.dna.moe.invalid"])(
    "rejects a noncanonical issuer host: %s",
    (host) => {
      const environment = validEnvironment();
      environment.OIDC_ISSUER_URL = `https://${host}/realms/sekai-viewer`;
      expect(() => readAcceptanceConfig(environment)).toThrow("OIDC_ISSUER_URL");
    }
  );

  it("rejects a short-name URL before any browser starts", () => {
    const environment = validEnvironment();
    environment.CLASSIC_BASE_URL = "https://classic-site-test/";
    expect(() => readAcceptanceConfig(environment)).toThrow("CLASSIC_BASE_URL");
  });

  it("rejects a role username that is not its exact reserved identity", () => {
    const environment = validEnvironment();
    const changedUsers = JSON.parse(environment.ACCEPTANCE_USERS_JSON) as Record<
      string,
      { username: string; password: string }
    >;
    changedUsers.ordinary = { ...changedUsers.ordinary!, username: "some-other-user" };
    environment.ACCEPTANCE_USERS_JSON = JSON.stringify(changedUsers);
    expect(() => readAcceptanceConfig(environment)).toThrow("ordinary credential entry");
  });

  it("rejects reused passwords without printing any credential value", () => {
    const environment = validEnvironment();
    const changedUsers = JSON.parse(environment.ACCEPTANCE_USERS_JSON) as Record<
      string,
      { username: string; password: string }
    >;
    changedUsers.other = { ...changedUsers.other!, password: changedUsers.ordinary!.password };
    environment.ACCEPTANCE_USERS_JSON = JSON.stringify(changedUsers);
    expect(() => readAcceptanceConfig(environment)).toThrow("other credential entry");
  });

  it("rejects missing or malformed OIDC client identifiers", () => {
    const environment = validEnvironment();
    environment.ACCEPTANCE_OIDC_CLIENT_ID = "other-client";
    expect(() => readAcceptanceConfig(environment)).toThrow("ACCEPTANCE_OIDC_CLIENT_ID");
  });
});
