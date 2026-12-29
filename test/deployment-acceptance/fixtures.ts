import { Buffer } from "node:buffer";
import { expect, type Browser, type BrowserContext, type Frame, type Page } from "@playwright/test";
import { TEST_HOSTS, type AcceptanceConfig, type AcceptanceCredential } from "./config.js";

export const SYNTHETIC_AD_CLIENT = "ca-pub-0000000000";
export const SYNTHETIC_AD_SCRIPT_URL =
  "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-0000000000";
const SIGN_IN_NAME = /sign in|account\.signIn/iu;
const SIGN_OUT_NAME = /sign out|account\.signOut/iu;

export type SyntheticAdMode = "filled" | "unfilled";
export type AcceptanceSite = "classic" | "neo";

export type SyntheticAdRequestRecord = {
  readonly url: string;
  readonly initiatorOrigin: string;
  readonly referrerOrigin: string | null;
};

export type NetworkGuard = {
  readonly blockedExternalRequests: () => number;
  readonly blockedWebSocketRequests: () => number;
  readonly blockedDocumentRedirects: () => number;
  readonly syntheticAdRequests: (origin: string) => number;
  readonly syntheticAdRecords: () => readonly SyntheticAdRequestRecord[];
};

export type AcceptanceBrowserSession = {
  readonly context: BrowserContext;
  readonly page: Page;
  readonly network: NetworkGuard;
  readonly close: () => Promise<void>;
};

export type ApiResult = {
  readonly status: number;
  readonly cacheControl: string | null;
  readonly body: unknown;
};

export type SyntheticAdState = {
  readonly source: string | null;
  readonly pushes: number;
  readonly scriptUrl: string | null;
};

type SyntheticAdsSetting = SyntheticAdMode | false;

const syntheticEnvironment: Readonly<
  Record<AcceptanceSite, ReadonlyArray<readonly [string, string]>>
> = {
  classic: [
    ["PUBLIC_ADSENSE_CLIENT", SYNTHETIC_AD_CLIENT],
    ["PUBLIC_ADSENSE_SLOT_HOME", "000001"],
    ["PUBLIC_ADSENSE_SLOT_DETAIL", "000002"]
  ],
  neo: [
    ["PUBLIC_ADSENSE_CLIENT", SYNTHETIC_AD_CLIENT],
    ["PUBLIC_ADSENSE_SLOT_NOW", "000003"],
    ["PUBLIC_ADSENSE_SLOT_LIST", "000004"],
    ["PUBLIC_ADSENSE_SLOT_DETAIL", "000005"]
  ]
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const applicationOrigins = (config: AcceptanceConfig): ReadonlySet<string> =>
  new Set([config.classic.origin, config.neo.origin, config.oidcIssuer.origin]);

const syntheticAdSource = (mode: SyntheticAdMode): string => `
  (() => {
    const queued = Array.isArray(window.adsbygoogle) ? [...window.adsbygoogle] : [];
    const status = ${JSON.stringify(mode === "unfilled" ? "unfilled" : "filled")};
    const ads = {
      push() {
        window.__svAcceptanceAdPushes = (window.__svAcceptanceAdPushes || 0) + 1;
        setTimeout(() => {
          document.querySelectorAll('ins.adsbygoogle').forEach((unit) => {
            unit.dataset.adStatus = status;
            if (status === "filled" && unit.dataset.adFormat === "auto") {
              const creative = document.createElement("div");
              creative.style.height = "98px";
              unit.replaceChildren(creative);
            }
          });
        }, 25);
        return 1;
      }
    };
    window.__svAcceptanceAdSource = "sv-acceptance-ad-stub-v1";
    window.adsbygoogle = ads;
    queued.forEach((unit) => ads.push(unit));
  })();
`;

const matchingBrace = (source: string, openIndex: number): number => {
  let depth = 0;
  let quote: "'" | '"' | "`" | null = null;
  let escaped = false;

  for (let index = openIndex; index < source.length; index += 1) {
    const character = source[index];
    const next = source[index + 1];
    if (character === undefined) break;

    if (quote !== null) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }

    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      continue;
    }
    if (character === "/" && next === "/") {
      const newline = source.indexOf("\n", index + 2);
      index = newline === -1 ? source.length : newline;
      continue;
    }
    if (character === "/" && next === "*") {
      const endComment = source.indexOf("*/", index + 2);
      if (endComment === -1) throw new Error("Acceptance SvelteKit HTML has an invalid comment");
      index = endComment + 1;
      continue;
    }
    if (character === "{") depth += 1;
    if (character === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  throw new Error("Acceptance SvelteKit HTML has an unclosed object");
};

const svelteKitEnvBounds = (html: string): { readonly start: number; readonly end: number } => {
  const bootstraps = [...html.matchAll(/__sveltekit_[\w$]+\s*=\s*\{/gu)];
  if (bootstraps.length !== 1) {
    throw new Error("Acceptance SvelteKit HTML must have one bootstrap object");
  }

  const bootstrap = bootstraps[0];
  const bootstrapIndex = bootstrap?.index;
  if (bootstrapIndex === undefined || !bootstrap?.[0]) {
    throw new Error("Acceptance SvelteKit HTML bootstrap is malformed");
  }
  const bootstrapOpen = html.indexOf("{", bootstrapIndex);
  const bootstrapClose = matchingBrace(html, bootstrapOpen);
  const objectBody = html.slice(bootstrapOpen + 1, bootstrapClose);
  const envProperties = [...objectBody.matchAll(/\benv\s*:\s*\{/gu)];
  if (envProperties.length !== 1) {
    throw new Error("Acceptance SvelteKit HTML must have one bootstrap env object");
  }

  const envProperty = envProperties[0];
  const envPropertyIndex = envProperty?.index;
  const envPropertyText = envProperty?.[0];
  if (envPropertyIndex === undefined || envPropertyText === undefined) {
    throw new Error("Acceptance SvelteKit HTML env object is malformed");
  }
  const envOpen = bootstrapOpen + 1 + envPropertyIndex + envPropertyText.lastIndexOf("{");
  const envClose = matchingBrace(html, envOpen);
  if (envClose > bootstrapClose) {
    throw new Error("Acceptance SvelteKit HTML env object is outside its bootstrap");
  }
  return { start: envOpen + 1, end: envClose };
};

/** Validate blank deployed public ad settings and optionally replace them in this browser response. */
export const configureSyntheticAdEnvironment = (
  html: string,
  site: AcceptanceSite,
  mode: SyntheticAdsSetting
): string => {
  const { start, end } = svelteKitEnvBounds(html);
  const env = html.slice(start, end);
  const settings = syntheticEnvironment[site];

  for (const [name] of settings) {
    const field = new RegExp(
      `(?<![\\w$])((?:"${name}"|'${name}'|${name})(?![\\w$])\\s*:\\s*)("[^"]*"|'[^']*')`,
      "gu"
    );
    const matches = [...env.matchAll(field)];
    if (matches.length !== 1) {
      throw new Error("Acceptance SvelteKit public ad settings must each occur exactly once");
    }
    const value = matches[0]?.[2];
    if (value !== "''" && value !== '""') {
      throw new Error("Acceptance SvelteKit public ad settings must be empty");
    }
  }

  if (mode === false) return html;
  let patchedEnv = env;
  for (const [name, value] of settings) {
    const field = new RegExp(
      `(?<![\\w$])((?:"${name}"|'${name}'|${name})(?![\\w$])\\s*:\\s*)(''|"")`,
      "gu"
    );
    patchedEnv = patchedEnv.replace(field, (_match, property: string) => {
      return `${property}${JSON.stringify(value)}`;
    });
  }
  return `${html.slice(0, start)}${patchedEnv}${html.slice(end)}`;
};

const classicGateway = "https://swfs-s3-prod.tailb18840.ts.net";
const classicOrigin = `https://${TEST_HOSTS.classic}`;

export const classicAsset = (url: URL, method: string, type: string, origin: string) => {
  if (origin !== classicOrigin || url.href !== classicGateway + url.pathname) return null;
  const regional = /^\/sekai-(?:jp|en|tc|kr|cn)-assets\/[\w./-]+$/u.test(url.pathname);
  const chart = /^\/sekai-music-charts\/(?:jp|en|tw|kr|cn)\/\d{4,8}\/[a-z]+\.(?:png|svg)$/u.test(
    url.pathname
  );
  if (regional && method === "GET" && type === "media" && url.pathname.endsWith(".mp3"))
    return "skip-audio";
  if (chart && method === "HEAD" && type === "fetch" && url.pathname.endsWith(".svg"))
    return "HEAD";
  if (chart && method === "GET" && type === "image") return "GET";
  if (
    regional &&
    method === "GET" &&
    type === "image" &&
    /\.(?:webp|png|jpe?g|avif)$/u.test(url.pathname)
  )
    return "GET";
  return null;
};

// Never pass browser headers, cookies or referrers to the static gateway.
export const readClassicAsset = async (url: URL, method: "HEAD" | "GET") => {
  const response = await fetch(url, {
    method,
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(10000)
  });
  const mime = response.headers.get("content-type")?.split(";")[0] ?? "";
  const expectedType = url.pathname.endsWith(".svg")
    ? mime === "image/svg+xml"
    : /^image\/(?:webp|png|jpeg|avif)$/u.test(mime);
  if (response.ok && method === "GET" && !expectedType) {
    await response.body?.cancel();
    throw new Error("Unexpected static image type");
  }
  const body =
    method === "GET" && response.ok ? Buffer.from(await response.arrayBuffer()) : undefined;
  if (!body) await response.body?.cancel();
  return {
    status: response.status,
    headers: {
      "access-control-allow-origin": classicOrigin,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'"
    },
    ...(body ? { body, contentType: mime } : {})
  };
};

export const auxiliaryResource = (url: URL, method: string, type: string) => {
  if (url.username || url.password) return null;
  if (url.origin === "https://seaweedfs-s3-test.tailb18840.ts.net") {
    if (method === "HEAD" && type === "fetch" && url.pathname.endsWith(".svg")) return "test-image";
    if (method !== "GET") return null;
    if (type === "image") return "test-image";
    if (type === "media" && url.pathname.endsWith(".mp3")) return "skip-audio";
  }
  if (
    url.origin === "https://i18n-json.sekai.best" &&
    method === "GET" &&
    type === "fetch" &&
    url.pathname.endsWith(".json")
  ) {
    return "dictionary-fallback";
  }
  return null;
};

// Chromium treats fulfilled documents differently from direct tailnet navigations.
// Playwright's local-network-access shortcut would also grant loopback access.
const allowTestSiteNetwork = async (context: BrowserContext, page: Page): Promise<void> => {
  // Detaching resets permissions. Closing the page releases its CDP session.
  const session = await context.newCDPSession(page);
  const { targetInfo } = await session.send("Target.getTargetInfo");
  const { browserContextId } = targetInfo;
  if (!browserContextId) throw new Error("Expected an isolated acceptance browser context");
  for (const host of [TEST_HOSTS.classic, TEST_HOSTS.neo]) {
    await session.send("Browser.grantPermissions", {
      browserContextId,
      origin: `https://${host}`,
      permissions: ["localNetwork"]
    });
  }
};

export const createBrowserSession = async (
  browser: Browser,
  config: AcceptanceConfig,
  options: {
    readonly viewport: { readonly width: number; readonly height: number };
    readonly syntheticAds?: SyntheticAdsSetting;
  }
): Promise<AcceptanceBrowserSession> => {
  const context = await browser.newContext({
    locale: "en-US",
    colorScheme: "light",
    viewport: options.viewport,
    serviceWorkers: "block",
    ignoreHTTPSErrors: false
  });
  const origins = applicationOrigins(config);
  const adRequests = new Map<string, number>();
  const adRequestRecords: SyntheticAdRequestRecord[] = [];
  let blockedExternalRequests = 0;
  let blockedWebSocketRequests = 0;
  let blockedDocumentRedirects = 0;
  const mode = options.syntheticAds ?? false;

  await context.routeWebSocket("**/*", async (websocket) => {
    blockedWebSocketRequests += 1;
    await websocket.close({ code: 1008, reason: "Acceptance WebSocket traffic is disabled" });
  });

  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const hasUserInfo = url.username !== "" || url.password !== "";

    if (url.origin === classicGateway) {
      const method = classicAsset(
        url,
        request.method(),
        request.resourceType(),
        new URL(request.frame().url()).origin
      );
      if (!method || method === "skip-audio") {
        if (!method) blockedExternalRequests += 1;
        await route.abort("blockedbyclient");
        return;
      }
      try {
        await route.fulfill(await readClassicAsset(url, method));
      } catch {
        blockedExternalRequests += 1;
        await route.abort("blockedbyclient");
      }
      return;
    }
    const resource = auxiliaryResource(url, request.method(), request.resourceType());
    if (resource === "skip-audio") {
      // Detail pages preload audio. Keep playback and media downloads out of P0.
      await route.abort("blockedbyclient");
      return;
    }
    if (resource === "dictionary-fallback") {
      // Exercise bundled English without sending any traffic to the public dictionary host.
      await route.fulfill({
        status: 404,
        headers: { "access-control-allow-origin": "*" },
        body: ""
      });
      return;
    }
    if (resource === "test-image") {
      const response = await route.fetch({ maxRedirects: 0 });
      try {
        if (response.status() >= 300 && response.status() < 400) {
          blockedExternalRequests += 1;
          await route.abort("blockedbyclient");
        } else {
          await route.fulfill({ response });
        }
      } finally {
        await response.dispose();
      }
      return;
    }

    if (url.protocol === "https:" && !hasUserInfo && origins.has(url.origin)) {
      const site =
        url.origin === config.classic.origin
          ? "classic"
          : url.origin === config.neo.origin
            ? "neo"
            : null;
      if (
        site !== null &&
        request.isNavigationRequest() &&
        request.resourceType() === "document" &&
        request.frame().parentFrame() === null
      ) {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() >= 300 && response.status() < 400) {
          blockedDocumentRedirects += 1;
          await route.fulfill({
            status: 502,
            contentType: "text/plain; charset=utf-8",
            headers: { "cache-control": "no-store" },
            body: "Acceptance runner rejected a document redirect."
          });
          return;
        }

        const contentType = response.headers()["content-type"]?.split(";", 1)[0]?.trim();
        if (response.status() !== 200 || contentType !== "text/html") {
          await route.fulfill({ response });
          return;
        }

        const originalHtml = await response.text();
        let browserHtml: string;
        try {
          browserHtml = configureSyntheticAdEnvironment(originalHtml, site, mode);
        } catch {
          await route.fulfill({
            status: 502,
            contentType: "text/plain; charset=utf-8",
            headers: { "cache-control": "no-store" },
            body: "Acceptance runner rejected invalid public ad configuration."
          });
          return;
        }
        await route.fulfill({ response, body: browserHtml });
        return;
      }
      await route.fallback();
      return;
    }

    if (url.href === SYNTHETIC_AD_SCRIPT_URL) {
      if (mode === false) {
        blockedExternalRequests += 1;
        await route.abort("blockedbyclient");
        return;
      }
      const initiatorOrigin = new URL(route.request().frame().url()).origin;
      if (!origins.has(initiatorOrigin)) {
        blockedExternalRequests += 1;
        await route.abort("blockedbyclient");
        return;
      }
      const referer = await route.request().headerValue("referer");
      const referrerOrigin = (() => {
        try {
          return referer ? new URL(referer).origin : null;
        } catch {
          return null;
        }
      })();
      const pageOrigin = initiatorOrigin;
      adRequests.set(pageOrigin, (adRequests.get(pageOrigin) ?? 0) + 1);
      adRequestRecords.push({ url: url.href, initiatorOrigin, referrerOrigin });
      await route.fulfill({
        status: 200,
        contentType: "application/javascript; charset=utf-8",
        headers: {
          "access-control-allow-origin": "*",
          "cache-control": "private, no-store"
        },
        body: syntheticAdSource(mode)
      });
      return;
    }

    blockedExternalRequests += 1;
    await route.abort("blockedbyclient");
  });

  const page = await context.newPage();
  try {
    await allowTestSiteNetwork(context, page);
  } catch (error) {
    await context.close();
    throw error;
  }
  return {
    context,
    page,
    network: {
      blockedExternalRequests: () => blockedExternalRequests,
      blockedWebSocketRequests: () => blockedWebSocketRequests,
      blockedDocumentRedirects: () => blockedDocumentRedirects,
      syntheticAdRequests: (origin) => adRequests.get(origin) ?? 0,
      syntheticAdRecords: () => [...adRequestRecords]
    },
    close: async () => {
      try {
        await Promise.all(context.pages().map((tab) => tab.close()));
        await context.unrouteAll({ behavior: "wait" });
      } finally {
        await context.close();
      }
    }
  };
};

export const siteUrl = (config: AcceptanceConfig, site: AcceptanceSite, path: string): string => {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Acceptance navigation paths must be origin-relative");
  }
  return new URL(path, config[site]).href;
};

/** Fail if a deployed app has any real slot or real AdSense script configured. */
export const assertDeploymentAdsDisabled = async (page: Page): Promise<void> => {
  await expect(page.locator("ins.adsbygoogle")).toHaveCount(0);
  await expect(page.locator('script[src*="adsbygoogle.js"]')).toHaveCount(0);
};

export const syntheticAdState = async (page: Page): Promise<SyntheticAdState> =>
  page.evaluate(() => {
    const windowWithAd = window as Window & {
      __svAcceptanceAdSource?: string;
      __svAcceptanceAdPushes?: number;
    };
    return {
      source: windowWithAd.__svAcceptanceAdSource ?? null,
      pushes: windowWithAd.__svAcceptanceAdPushes ?? 0,
      scriptUrl:
        document.querySelector<HTMLScriptElement>('script[src*="adsbygoogle.js"]')?.src ?? null
    };
  });

const authPath = (config: AcceptanceConfig): string =>
  `${config.oidcIssuer.pathname}/protocol/openid-connect/auth`;

const loginActionPath = (config: AcceptanceConfig): string =>
  `${config.oidcIssuer.pathname}/login-actions/authenticate`;

const logoutPath = (config: AcceptanceConfig): string =>
  `${config.oidcIssuer.pathname}/protocol/openid-connect/logout`;

const isAllowedApplicationURL = (url: URL): boolean =>
  url.protocol === "https:" &&
  url.port === "" &&
  url.username === "" &&
  url.password === "" &&
  ([TEST_HOSTS.classic, TEST_HOSTS.neo, TEST_HOSTS.oidc] as readonly string[]).includes(
    url.hostname
  );

const waitForAuthorizationRequest = (page: Page, config: AcceptanceConfig) =>
  page.waitForRequest(
    (request) => {
      try {
        const url = new URL(request.url());
        return url.origin === config.oidcIssuer.origin && url.pathname === authPath(config);
      } catch {
        return false;
      }
    },
    { timeout: 45_000 }
  );

const assertAuthorizationRequest = (
  requestUrl: string,
  config: AcceptanceConfig,
  expectedReturn: URL
): void => {
  const url = new URL(requestUrl);
  const redirectUriText = url.searchParams.get("redirect_uri");
  const redirectUri = (() => {
    try {
      return redirectUriText ? new URL(redirectUriText) : null;
    } catch {
      return null;
    }
  })();
  if (
    url.origin !== config.oidcIssuer.origin ||
    url.pathname !== authPath(config) ||
    url.searchParams.get("client_id") !== config.oidcClientId ||
    url.searchParams.get("response_type") !== "code" ||
    url.searchParams.get("code_challenge_method") !== "S256" ||
    redirectUri === null ||
    redirectUri.origin !== expectedReturn.origin ||
    redirectUri.pathname !== expectedReturn.pathname ||
    redirectUri.search !== expectedReturn.search ||
    redirectUri.hash !== ""
  ) {
    throw new Error("The OIDC authorization target is not the configured Test realm and client");
  }
};

const assertKeycloakLoginForm = async (page: Page, config: AcceptanceConfig): Promise<void> => {
  const current = new URL(page.url());
  if (
    current.origin !== config.oidcIssuer.origin ||
    current.pathname !== authPath(config) ||
    current.searchParams.get("client_id") !== config.oidcClientId
  ) {
    throw new Error("The credential page is not the configured Test realm and client");
  }

  const form = page.locator("form#kc-form-login");
  await expect(form).toHaveCount(1);
  const validFormTarget = await form.evaluate(
    (element, expected) => {
      const candidate = element as HTMLFormElement;
      let action: URL;
      try {
        action = new URL(candidate.getAttribute("action") ?? "", location.href);
      } catch {
        return false;
      }
      return (
        candidate.method.toUpperCase() === "POST" &&
        action.origin === expected.origin &&
        action.pathname === expected.path &&
        action.searchParams.get("client_id") === expected.clientId &&
        candidate.querySelector("#username") !== null &&
        candidate.querySelector("#password") !== null &&
        candidate.querySelector("#kc-login") !== null
      );
    },
    {
      origin: config.oidcIssuer.origin,
      path: loginActionPath(config),
      clientId: config.oidcClientId
    }
  );
  if (!validFormTarget) throw new Error("The Keycloak credential form target is not accepted");
  await expect(form.locator("#username")).toBeVisible();
  await expect(form.locator("#password")).toBeVisible();
};

const trackReturnNavigation = (
  page: Page,
  target: { readonly origin: string; readonly path: string },
  returnPath: string
): { observed: () => boolean; stop: () => void } => {
  let observed = false;
  const listener = (frame: Frame): void => {
    if (frame !== page.mainFrame()) return;
    try {
      const url = new URL(frame.url());
      if (url.origin === target.origin && url.pathname === returnPath) observed = true;
    } catch {
      observed = false;
    }
  };
  page.on("framenavigated", listener);
  return {
    observed: () => observed,
    stop: () => page.off("framenavigated", listener)
  };
};

const waitForReturn = async (
  page: Page,
  target: { readonly origin: string; readonly path: string },
  navigation: { readonly observed: () => boolean }
): Promise<void> => {
  await expect.poll(navigation.observed, { timeout: 45_000 }).toBe(true);
  await page.waitForURL((url) => url.origin === target.origin && url.pathname === target.path, {
    timeout: 45_000
  });
};

export const signIn = async (
  page: Page,
  target: {
    readonly origin: string;
    readonly path: string;
  },
  targetUrl: string,
  credential: AcceptanceCredential,
  config: AcceptanceConfig,
  credentialPromptExpected: boolean
): Promise<void> => {
  await page.goto(targetUrl);
  const returnUri = new URL(targetUrl);
  returnUri.hash = "";
  const navigation = trackReturnNavigation(page, target, returnUri.pathname);
  try {
    const scope = target.origin === config.neo.origin ? page.locator('[aria-modal="true"]') : page;
    const signInButton = scope
      .getByRole("button", { name: SIGN_IN_NAME })
      .filter({ visible: true })
      .first();
    await expect(signInButton).toBeVisible();
    const [request] = await Promise.all([
      waitForAuthorizationRequest(page, config),
      signInButton.click()
    ]);
    assertAuthorizationRequest(request.url(), config, returnUri);

    if (credentialPromptExpected) {
      await page.waitForURL(
        (url) =>
          url.origin === config.oidcIssuer.origin &&
          url.pathname === authPath(config) &&
          url.searchParams.get("client_id") === config.oidcClientId,
        { timeout: 45_000 }
      );
      await assertKeycloakLoginForm(page, config);
      await page.locator("#username").fill(credential.username);
      await page.locator("#password").fill(credential.password);
      await page.locator("#kc-login").click();
    }

    await waitForReturn(page, target, navigation);
    await expect(
      page.getByRole("button", { name: SIGN_OUT_NAME }).filter({ visible: true }).first()
    ).toBeVisible();
  } finally {
    navigation.stop();
  }
};

export const signInNeo = async (
  page: Page,
  config: AcceptanceConfig,
  credential: AcceptanceCredential,
  credentialPromptExpected: boolean
): Promise<void> => {
  await signIn(
    page,
    { origin: config.neo.origin, path: "/me" },
    siteUrl(config, "neo", "/redeem"),
    credential,
    config,
    credentialPromptExpected
  );
  const overlay = page.locator('[aria-modal="true"]');
  await expect(overlay).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(overlay).toHaveCount(0);
};

export const signOut = async (
  page: Page,
  target: { readonly origin: string; readonly path: string },
  config: AcceptanceConfig
): Promise<void> => {
  const navigation = trackReturnNavigation(page, target, target.path);
  try {
    const logoutRequest = page.waitForRequest(
      (request) => {
        try {
          const url = new URL(request.url());
          return url.origin === config.oidcIssuer.origin && url.pathname === logoutPath(config);
        } catch {
          return false;
        }
      },
      { timeout: 45_000 }
    );
    await page
      .getByRole("button", { name: SIGN_OUT_NAME })
      .filter({ visible: true })
      .first()
      .click();
    const request = await logoutRequest;
    const url = new URL(request.url());
    const redirectText = url.searchParams.get("post_logout_redirect_uri");
    let redirect: URL | null = null;
    try {
      redirect = redirectText ? new URL(redirectText) : null;
    } catch {
      redirect = null;
    }
    if (
      url.searchParams.get("client_id") !== config.oidcClientId ||
      !url.searchParams.has("id_token_hint") ||
      redirect?.origin !== target.origin ||
      redirect?.pathname !== target.path
    ) {
      throw new Error("The OIDC logout target is not the configured Test realm and client");
    }
    await waitForReturn(page, target, navigation);
    await expect(
      page.getByRole("button", { name: SIGN_IN_NAME }).filter({ visible: true }).first()
    ).toBeVisible();
  } finally {
    navigation.stop();
  }
};

export const expectCredentialPrompt = async (
  page: Page,
  config: AcceptanceConfig
): Promise<void> => {
  const current = new URL(page.url());
  if (!isAllowedApplicationURL(current) || current.origin === config.oidcIssuer.origin) {
    throw new Error("Credential re-prompt must start on a configured Test application");
  }
  const authRequest = waitForAuthorizationRequest(page, config);
  await page.getByRole("button", { name: SIGN_IN_NAME }).filter({ visible: true }).first().click();
  const request = await authRequest;
  assertAuthorizationRequest(request.url(), config, current);
  await page.waitForURL(
    (url) =>
      url.origin === config.oidcIssuer.origin &&
      url.pathname === authPath(config) &&
      url.searchParams.get("client_id") === config.oidcClientId,
    { timeout: 45_000 }
  );
  await assertKeycloakLoginForm(page, config);
};

export const apiRequest = async (
  page: Page,
  path: string,
  options: {
    readonly token?: string;
    readonly method?: "GET" | "POST" | "PUT" | "DELETE";
    readonly body?: unknown;
  } = {}
): Promise<ApiResult> => {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Acceptance API paths must be origin-relative");
  }

  const current = new URL(page.url());
  if (!isAllowedApplicationURL(current) || current.origin === `https://${TEST_HOSTS.oidc}`) {
    throw new Error("API requests must stay on a configured Test application origin");
  }
  const requestUrl = new URL(path, current);
  if (requestUrl.origin !== current.origin) {
    throw new Error("API requests must stay on the current Test application origin");
  }
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await page.context().request.fetch(requestUrl.href, {
    method: options.method ?? "GET",
    headers,
    data: options.body === undefined ? undefined : JSON.stringify(options.body),
    maxRedirects: 0
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Empty and non-JSON responses are represented as null in the safe result.
  }
  return {
    status: response.status(),
    cacheControl: response.headers()["cache-control"] ?? null,
    body: payload
  };
};

export const captureBearer = (page: Page, origin: string) => {
  let token: string | null = null;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin || !url.pathname.startsWith("/api/account/")) return;
    void request
      .headerValue("authorization")
      .then((authorization) => {
        if (authorization?.startsWith("Bearer ")) token = authorization.slice("Bearer ".length);
      })
      .catch(() => undefined);
  });

  return {
    async wait(): Promise<string> {
      await expect.poll(() => token !== null, { timeout: 30_000 }).toBe(true);
      if (token === null) throw new Error("Expected a signed-in account request");
      return token;
    }
  };
};

export const captureNeoBearer = (page: Page, config: AcceptanceConfig) =>
  captureBearer(page, config.neo.origin);

export const subjectOf = (token: string): string => {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("The Test issuer returned a non-JWT access token");
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
  } catch {
    throw new Error("The Test issuer returned an unreadable access-token payload");
  }
  if (!isRecord(decoded) || typeof decoded.sub !== "string" || decoded.sub.length === 0) {
    throw new Error("The Test issuer access token has no subject");
  }
  return decoded.sub;
};

export const recordOf = (value: unknown): Record<string, unknown> | null =>
  isRecord(value) ? value : null;

export const assertContained = (network: NetworkGuard): void => {
  expect(network.blockedExternalRequests()).toBe(0);
  expect(network.blockedWebSocketRequests()).toBe(0);
  expect(network.blockedDocumentRedirects()).toBe(0);
};
