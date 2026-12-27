export const ACCEPTANCE_USER_KEYS = [
  "ordinary",
  "other",
  "level1",
  "level2",
  "level3",
  "level4",
  "expired",
  "ticket",
  "vote",
  "sync",
  "passkey"
] as const;

export type AcceptanceUserKey = (typeof ACCEPTANCE_USER_KEYS)[number];

export type AcceptanceCredential = {
  readonly username: string;
  readonly password: string;
};

export type AcceptanceConfig = {
  readonly classic: URL;
  readonly neo: URL;
  readonly oidcIssuer: URL;
  readonly oidcClientId: string;
  readonly users: Readonly<Record<AcceptanceUserKey, AcceptanceCredential>>;
  readonly ticketCode: string;
  readonly pollId: string;
};

export const TEST_HOSTS = {
  classic: "classic-site-test.tailb18840.ts.net",
  neo: "neo-site-test.tailb18840.ts.net",
  oidc: "keycloak-test.tailb18840.ts.net"
} as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const required = (env: Readonly<Record<string, string | undefined>>, name: string): string => {
  const value = env[name];
  if (!value) throw new Error(`Missing required acceptance setting: ${name}`);
  return value;
};

const exactHttpsUrl = (value: string, setting: string, hostname: string, pathname: string): URL => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${setting} must be a valid HTTPS URL for the Test tailnet host`);
  }

  if (
    url.protocol !== "https:" ||
    url.hostname !== hostname ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname !== pathname ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new Error(`${setting} must use the exact Test tailnet host and path`);
  }

  return url;
};

const credentialsOf = (raw: string): Readonly<Record<AcceptanceUserKey, AcceptanceCredential>> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error("ACCEPTANCE_USERS_JSON must be valid JSON with the documented user map");
  }

  if (!isRecord(parsed)) {
    throw new Error("ACCEPTANCE_USERS_JSON must be an object with the documented user map");
  }

  const keys = Object.keys(parsed);
  if (
    keys.length !== ACCEPTANCE_USER_KEYS.length ||
    ACCEPTANCE_USER_KEYS.some((key) => !Object.hasOwn(parsed, key))
  ) {
    throw new Error("ACCEPTANCE_USERS_JSON must contain exactly the documented acceptance users");
  }

  const credentials = {} as Record<AcceptanceUserKey, AcceptanceCredential>;
  const passwords = new Set<string>();
  for (const key of ACCEPTANCE_USER_KEYS) {
    const user = parsed[key];
    if (
      !isRecord(user) ||
      typeof user.username !== "string" ||
      user.username !== `sv-acceptance-${key}` ||
      typeof user.password !== "string" ||
      user.password.length < 20 ||
      passwords.has(user.password)
    ) {
      throw new Error(`ACCEPTANCE_USERS_JSON has an invalid ${key} credential entry`);
    }
    passwords.add(user.password);
    credentials[key] = { username: user.username, password: user.password };
  }

  return credentials;
};

export const readAcceptanceConfig = (
  env: Readonly<Record<string, string | undefined>> = process.env
): AcceptanceConfig => {
  const classic = exactHttpsUrl(
    required(env, "CLASSIC_BASE_URL"),
    "CLASSIC_BASE_URL",
    TEST_HOSTS.classic,
    "/"
  );
  const neo = exactHttpsUrl(required(env, "NEO_BASE_URL"), "NEO_BASE_URL", TEST_HOSTS.neo, "/");
  const oidcIssuer = exactHttpsUrl(
    required(env, "OIDC_ISSUER_URL"),
    "OIDC_ISSUER_URL",
    TEST_HOSTS.oidc,
    "/realms/sekai-viewer"
  );
  const oidcClientId = required(env, "ACCEPTANCE_OIDC_CLIENT_ID");
  const ticketCode = required(env, "ACCEPTANCE_TICKET_CODE");
  const pollId = required(env, "ACCEPTANCE_POLL_ID");

  if (oidcClientId !== "sekai-viewer-test") {
    throw new Error("ACCEPTANCE_OIDC_CLIENT_ID is invalid");
  }
  if (!/^[0-9A-HJKMNP-TV-Z]{16}$/u.test(ticketCode))
    throw new Error("ACCEPTANCE_TICKET_CODE is invalid");
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/u.test(pollId)) {
    throw new Error("ACCEPTANCE_POLL_ID is invalid");
  }

  return {
    classic,
    neo,
    oidcIssuer,
    oidcClientId,
    users: credentialsOf(required(env, "ACCEPTANCE_USERS_JSON")),
    ticketCode,
    pollId
  };
};
