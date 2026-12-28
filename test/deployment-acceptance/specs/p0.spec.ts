import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { readAcceptanceConfig, type AcceptanceUserKey } from "../config.js";
import {
  apiRequest,
  assertContained,
  assertDeploymentAdsDisabled,
  captureBearer,
  createBrowserSession,
  expectCredentialPrompt,
  recordOf,
  signIn,
  signInNeo,
  signOut,
  siteUrl,
  syntheticAdState,
  SYNTHETIC_AD_CLIENT,
  SYNTHETIC_AD_SCRIPT_URL,
  subjectOf
} from "../fixtures.js";
import type { Page, Response } from "@playwright/test";

const config = () => readAcceptanceConfig();
const mobileViewport = { width: 390, height: 844 };

const assertPrivateNoStore = (cacheControl: string | null): void => {
  expect(cacheControl?.toLowerCase()).toContain("private");
  expect(cacheControl?.toLowerCase()).toContain("no-store");
};

const entitlementOf = (value: unknown): Record<string, unknown> => {
  const entitlement = recordOf(value);
  if (!entitlement) throw new Error("The Test account entitlement response is malformed");
  return entitlement;
};

const activeAdFree = (entitlement: Record<string, unknown>): boolean => {
  const until = recordOf(entitlement.adFree)?.until;
  return typeof until === "string" && Date.parse(until) > Date.now();
};

const expectSyntheticAdProcessed = async (page: Page): Promise<void> => {
  await expect.poll(async () => (await syntheticAdState(page)).pushes).toBe(1);
  expect(await syntheticAdState(page)).toEqual({
    source: "sv-acceptance-ad-stub-v1",
    pushes: 1,
    scriptUrl: SYNTHETIC_AD_SCRIPT_URL
  });
};

// Hard navigation drops the in-memory access token. Check each recovery boundary
// separately without returning stored credentials or token response bodies.
const openSignedInClassicHome = async (page: Page, acceptance: ReturnType<typeof config>) => {
  const stored = () => page.evaluate(() => Boolean(localStorage.getItem("classic_auth")));
  expect(await stored()).toBe(true);
  const endpoint = `${acceptance.oidcIssuer.href}/protocol/openid-connect/token`;
  const requested = page
    .waitForRequest((request) => request.url() === endpoint && request.method() === "POST", {
      timeout: 20_000
    })
    .catch(() => null);
  const home = await page.goto(siteUrl(acceptance, "classic", "/"));
  expect(home?.status()).toBe(200);
  expect(await stored()).toBe(true);
  const request = await requested;
  if (!request) throw new Error("Classic did not initiate session recovery");
  const refresh = await request.response();
  if (!refresh) {
    const reason = request.failure()?.errorText;
    if (reason === "net::ERR_ABORTED") throw new Error("Classic cancelled session recovery");
    if (reason === "net::ERR_FAILED") throw new Error("Browser rejected session recovery");
    throw new Error("Classic session recovery transport failed");
  }
  expect(refresh.status()).toBe(200);
  expect(await stored()).toBe(true);
};

const watchEntitlements = (page: Page, origin: string) => {
  let latestStatus: number | null = null;
  let responseCount = 0;
  const listener = (response: Response): void => {
    try {
      const url = new URL(response.url());
      if (url.origin === origin && url.pathname === "/api/account/entitlements") {
        latestStatus = response.status();
        responseCount += 1;
      }
    } catch {
      latestStatus = null;
    }
  };
  page.on("response", listener);
  return {
    status: () => latestStatus,
    count: () => responseCount,
    stop: () => page.off("response", listener)
  };
};

const recordsOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.flatMap((entry) => {
        const record = recordOf(entry);
        return record ? [record] : [];
      })
    : [];

const assertEntitlementLevel = async (
  page: Page,
  token: string,
  expectedLevel: number
): Promise<Record<string, unknown>> => {
  const response = await apiRequest(page, "/api/account/entitlements", { token });
  expect(response.status).toBe(200);
  assertPrivateNoStore(response.cacheControl);
  const entitlement = entitlementOf(response.body);
  expect(entitlement.level).toBe(expectedLevel);
  return entitlement;
};

const getDetailPath = async (
  page: Page,
  site: "classic" | "neo",
  family: "card" | "event" | "music" | "gacha" | "live"
): Promise<string | null> =>
  page.locator("a[href]").evaluateAll(
    (anchors, input) => {
      const patterns: Record<string, RegExp> = {
        card: /^\/card\/jp\/[^/?#]+$/u,
        event: /^\/event\/jp\/[^/?#]+$/u,
        music: /^\/music\/jp\/[^/?#]+$/u,
        gacha: /^\/gacha\/jp\/[^/?#]+$/u,
        live: input.site === "classic" ? /^\/virtual-live\/jp\/[^/?#]+$/u : /^\/live\/jp\/[^/?#]+$/u
      };
      const pattern = patterns[input.family];
      for (const anchor of anchors) {
        const href = anchor.getAttribute("href");
        if (!href) continue;
        try {
          const url = new URL(href, location.origin);
          if (url.origin === location.origin && pattern.test(url.pathname)) {
            return `${url.pathname}${url.search}`;
          }
        } catch {
          // A malformed or non-URL link is not a representative detail route.
        }
      }
      return null;
    },
    { site, family }
  );

test("[AC-P0-001] Public pages, private account APIs, restrictions and callback headers", async ({
  browser
}) => {
  const acceptance = config();
  const session = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });
  try {
    const classicHome = await session.page.goto(siteUrl(acceptance, "classic", "/"));
    expect(classicHome?.status()).toBe(200);
    await assertDeploymentAdsDisabled(session.page);
    const classicEntitlements = await apiRequest(session.page, "/api/account/entitlements");
    expect(classicEntitlements.status).toBe(401);
    assertPrivateNoStore(classicEntitlements.cacheControl);
    const classicSync = await apiRequest(session.page, "/api/account/data");
    expect(classicSync.status).toBe(404);
    assertPrivateNoStore(classicSync.cacheControl);
    const classicAdmin = await apiRequest(session.page, "/api/account/admin/polls");
    expect(classicAdmin.status).toBe(404);
    assertPrivateNoStore(classicAdmin.cacheControl);

    const callback = await session.page.goto(
      siteUrl(acceptance, "classic", "/link/patreon?code=acceptance-callback&state=acceptance")
    );
    expect(callback?.status()).toBe(200);
    expect(callback?.headers()["referrer-policy"]?.toLowerCase()).toBe("no-referrer");
    assertPrivateNoStore(callback?.headers()["cache-control"] ?? null);
    await expect(session.page.locator("ins.adsbygoogle")).toHaveCount(0);
    expect(session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(0);

    const neoCallback = await session.page.goto(
      siteUrl(acceptance, "neo", "/link/patreon?error=access_denied&state=acceptance-callback")
    );
    expect(neoCallback?.status()).toBe(200);
    expect(neoCallback?.headers()["referrer-policy"]?.toLowerCase()).toBe("no-referrer");
    assertPrivateNoStore(neoCallback?.headers()["cache-control"] ?? null);

    const neoHome = await session.page.goto(siteUrl(acceptance, "neo", "/"));
    expect(neoHome?.status()).toBe(200);
    await assertDeploymentAdsDisabled(session.page);
    for (const path of ["/api/account/data", "/api/account/entitlements", "/api/account/votes"]) {
      const response = await apiRequest(session.page, path);
      expect(response.status).toBe(401);
      assertPrivateNoStore(response.cacheControl);
    }
    const neoAdmin = await apiRequest(session.page, "/api/account/admin/polls");
    expect(neoAdmin.status).toBe(401);
    assertPrivateNoStore(neoAdmin.cacheControl);
    expect(session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(0);
    expect(session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(0);
    assertContained(session.network);
  } finally {
    await session.close();
  }
});

test("[AC-P0-002] Both sites serve real list/detail components with synthetic ads", async ({
  browser
}) => {
  test.setTimeout(180_000);
  const acceptance = config();
  const session = await createBrowserSession(browser, acceptance, {
    viewport: mobileViewport,
    syntheticAds: "filled"
  });
  const listByFamily = {
    card: "/cards/jp",
    event: "/events/jp",
    music: "/musics/jp",
    gacha: "/gachas/jp",
    live: "/virtual-lives/jp"
  } as const;
  const neoCategory = {
    card: "cards",
    event: "events",
    music: "songs",
    gacha: "gacha",
    live: "live"
  } as const;

  try {
    for (const site of ["classic", "neo"] as const) {
      const home = await session.page.goto(siteUrl(acceptance, site, "/"));
      expect(home?.status()).toBe(200);

      await session.page.locator("ins.adsbygoogle").scrollIntoViewIfNeeded();
      await expectSyntheticAdProcessed(session.page);

      for (const family of ["card", "event", "music", "gacha", "live"] as const) {
        const listPath =
          site === "classic"
            ? listByFamily[family]
            : `/library?cat=${neoCategory[family]}&region=jp`;
        const beforeList = session.network.syntheticAdRequests(acceptance[site].origin);
        const listing = await session.page.goto(siteUrl(acceptance, site, listPath));
        expect(listing?.status()).toBe(200);
        // Finish the lazy Library ad before taking the detail request baseline.
        if (site === "neo") {
          const listUnit = session.page.locator("ins.adsbygoogle");
          await expect(listUnit).toHaveCount(1);
          await expect(listUnit).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
          await expect(listUnit).toHaveAttribute("data-ad-slot", "000004");
          await listUnit.scrollIntoViewIfNeeded();
          await expect(listUnit).toBeVisible();
          await expectSyntheticAdProcessed(session.page);
          expect(session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(beforeList + 1);
        }
        await expect.poll(() => getDetailPath(session.page, site, family)).not.toBeNull();
        const detailPath = await getDetailPath(session.page, site, family);
        if (detailPath === null) throw new Error("A required Test detail fixture is unavailable");

        const requestCount = session.network.syntheticAdRequests(acceptance[site].origin);
        const detail = await session.page.goto(siteUrl(acceptance, site, detailPath));
        expect(detail?.status()).toBe(200);
        const synthetic = session.page.locator("ins.adsbygoogle");
        // VirtualLiveView has no Neo ad slot. Classic still requires a detail banner.
        if (site === "neo" && family === "live") {
          await expect(session.page.locator("main")).toBeVisible();
          await assertDeploymentAdsDisabled(session.page);
          expect(session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(requestCount);
          continue;
        }
        await expect(synthetic).toHaveCount(1);
        await expect(synthetic).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
        await expect(synthetic).toHaveAttribute(
          "data-ad-slot",
          site === "classic" ? "000002" : "000005"
        );
        await synthetic.scrollIntoViewIfNeeded();
        await expect(synthetic).toBeVisible();
        await expect
          .poll(() => session.network.syntheticAdRequests(acceptance[site].origin))
          .toBe(requestCount + 1);
        await expectSyntheticAdProcessed(session.page);
        if (site === "classic") {
          const fixedOverlay = await session.page
            .locator("ins.adsbygoogle")
            .evaluateAll((units) =>
              units.some((unit) => getComputedStyle(unit).position === "fixed")
            );
          expect(fixedOverlay).toBe(false);
        }
      }
    }
    assertContained(session.network);
  } finally {
    await session.close();
  }
});

test("[AC-P0-003] OIDC returns to both sites, shares one subject and requires credentials after logout", async ({
  browser
}) => {
  const acceptance = config();
  const session = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });
  try {
    const classicBearer = captureBearer(session.page, acceptance.classic.origin);
    await signIn(
      session.page,
      { origin: acceptance.classic.origin, path: "/settings" },
      siteUrl(acceptance, "classic", "/settings"),
      acceptance.users.level1,
      acceptance,
      true
    );
    const classicToken = await classicBearer.wait();
    const classicEntitlement = await assertEntitlementLevel(session.page, classicToken, 1);

    const neoBearer = captureBearer(session.page, acceptance.neo.origin);
    await signInNeo(session.page, acceptance, acceptance.users.level1, false);
    const neoToken = await neoBearer.wait();
    expect(subjectOf(neoToken)).toBe(subjectOf(classicToken));
    const neoEntitlement = await assertEntitlementLevel(session.page, neoToken, 1);
    expect(neoEntitlement.level).toBe(classicEntitlement.level);
    expect(neoEntitlement.until).toBe(classicEntitlement.until);
    expect(neoEntitlement.adFree).toEqual(classicEntitlement.adFree);

    await signOut(session.page, { origin: acceptance.neo.origin, path: "/me" }, acceptance);
    await expectCredentialPrompt(session.page, acceptance);
    assertContained(session.network);
  } finally {
    await session.close();
  }
});

test("[AC-P0-004] Different Neo identities cannot read another account's sync document", async ({
  browser
}) => {
  test.setTimeout(150_000);
  const acceptance = config();
  const ordinary = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });
  const other = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });

  try {
    const ordinaryBearer = captureBearer(ordinary.page, acceptance.neo.origin);
    await signInNeo(ordinary.page, acceptance, acceptance.users.ordinary, true);
    const token = await ordinaryBearer.wait();
    const otherBearer = captureBearer(other.page, acceptance.neo.origin);
    await signInNeo(other.page, acceptance, acceptance.users.other, true);
    const otherToken = await otherBearer.wait();
    expect(subjectOf(token)).not.toBe(subjectOf(otherToken));

    const before = await apiRequest(ordinary.page, "/api/account/data", { token });
    expect(before.status).toBe(200);
    const beforeRecord = recordOf(before.body);
    expect(beforeRecord).not.toBeNull();
    const revision = beforeRecord?.revision;
    if (typeof revision !== "number") throw new Error("The Test account revision is invalid");
    const marker = `acceptance-isolation-${randomUUID()}`;
    const markerDocument = {
      format: "sekai-viewer-neo-sync",
      version: 1,
      id: randomUUID(),
      keys: { favoriteStories: { value: [marker], updatedAt: Date.now() } }
    };

    const write = await apiRequest(ordinary.page, "/api/account/data", {
      token,
      method: "PUT",
      body: { data: markerDocument, revision }
    });
    expect([200, 204]).toContain(write.status);

    const writerData = await apiRequest(ordinary.page, "/api/account/data", { token });
    expect(writerData.status).toBe(200);
    const writerDocument = recordOf(recordOf(writerData.body)?.data);
    const writerKeys = recordOf(writerDocument?.keys);
    const writerFavorites = recordOf(writerKeys?.favoriteStories);
    expect(writerFavorites?.value).toContain(marker);

    const otherData = await apiRequest(other.page, "/api/account/data", { token: otherToken });
    expect(otherData.status).toBe(200);
    expect(JSON.stringify(otherData.body) ?? "").not.toContain(marker);
  } finally {
    assertContained(ordinary.network);
    assertContained(other.network);
    await ordinary.close();
    await other.close();
  }
});

test("[AC-P0-005] Neo sync joins a setting between two isolated browser contexts", async ({
  browser
}) => {
  test.setTimeout(150_000);
  const acceptance = config();
  const first = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });
  const second = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });
  try {
    await first.context.addInitScript(
      ({ host, stamp }) => {
        if (location.hostname !== host) return;
        localStorage.setItem("neo_clock", "24h");
        localStorage.setItem("neo_settings_at", String(stamp));
      },
      { host: acceptance.neo.hostname, stamp: Date.now() }
    );

    const firstBearer = captureBearer(first.page, acceptance.neo.origin);
    await signInNeo(first.page, acceptance, acceptance.users.sync, true);
    const firstToken = await firstBearer.wait();
    await expect
      .poll(async () => {
        const result = await apiRequest(first.page, "/api/account/data", { token: firstToken });
        const data = recordOf(recordOf(result.body)?.data);
        const settings = recordOf(recordOf(data?.keys)?.settings);
        return recordOf(settings?.value)?.neo_clock === "24h";
      })
      .toBe(true);

    const secondBearer = captureBearer(second.page, acceptance.neo.origin);
    await signInNeo(second.page, acceptance, acceptance.users.sync, true);
    await secondBearer.wait();
    await expect
      .poll(() => second.page.evaluate(() => localStorage.getItem("neo_clock")))
      .toBe("24h");

    assertContained(first.network);
    assertContained(second.network);
  } finally {
    await first.close();
    await second.close();
  }
});

test("[AC-P0-006] Ticket redemption changes both-site entitlements and synthetic ad visibility", async ({
  browser
}) => {
  const acceptance = config();
  const session = await createBrowserSession(browser, acceptance, {
    viewport: mobileViewport,
    syntheticAds: "filled"
  });
  try {
    const neoBearer = captureBearer(session.page, acceptance.neo.origin);
    await signInNeo(session.page, acceptance, acceptance.users.ticket, true);
    const neoToken = await neoBearer.wait();
    const beforeNeo = await assertEntitlementLevel(session.page, neoToken, 0);
    expect(activeAdFree(beforeNeo)).toBe(false);

    await session.page.goto(siteUrl(acceptance, "neo", "/"));
    const neoUnitBefore = session.page.locator("ins.adsbygoogle");
    await expect(neoUnitBefore).toHaveCount(1);
    await expect(neoUnitBefore).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
    await expect(neoUnitBefore).toHaveAttribute("data-ad-slot", "000003");
    await neoUnitBefore.scrollIntoViewIfNeeded();
    await expect(neoUnitBefore).toBeVisible();
    await expect.poll(() => session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(1);
    await expectSyntheticAdProcessed(session.page);

    const classicBearer = captureBearer(session.page, acceptance.classic.origin);
    await signIn(
      session.page,
      { origin: acceptance.classic.origin, path: "/settings" },
      siteUrl(acceptance, "classic", "/settings"),
      acceptance.users.ticket,
      acceptance,
      false
    );
    const classicToken = await classicBearer.wait();
    const beforeClassic = await assertEntitlementLevel(session.page, classicToken, 0);
    expect(activeAdFree(beforeClassic)).toBe(false);
    await openSignedInClassicHome(session.page, acceptance);
    const classicUnitBefore = session.page.locator("ins.adsbygoogle");
    await expect(classicUnitBefore).toHaveCount(1);
    await expect(classicUnitBefore).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
    await expect(classicUnitBefore).toHaveAttribute("data-ad-slot", "000001");
    await classicUnitBefore.scrollIntoViewIfNeeded();
    await expect(classicUnitBefore).toBeVisible();
    await expect.poll(() => session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(1);
    await expectSyntheticAdProcessed(session.page);

    await session.page.goto(siteUrl(acceptance, "neo", "/me"));
    await expect(
      session.page.getByRole("button", { name: /sign out|account\.signOut/iu }).first()
    ).toBeVisible();
    const redeemed = await apiRequest(session.page, "/api/account/tickets/redeem", {
      token: neoToken,
      method: "POST",
      body: { code: acceptance.ticketCode }
    });
    expect(redeemed.status).toBe(200);
    const redeemedEntitlement = entitlementOf(redeemed.body);
    const adFree = recordOf(redeemedEntitlement.adFree);
    expect(redeemedEntitlement.level).toBe(2);
    expect(redeemedEntitlement.sources).toEqual(["ticket"]);
    expect(redeemedEntitlement.until).toBe(adFree?.until);
    expect(typeof adFree?.until).toBe("string");
    expect(Date.parse(String(adFree?.until))).toBeGreaterThan(Date.now());
    expect(activeAdFree(redeemedEntitlement)).toBe(true);

    const duplicate = await apiRequest(session.page, "/api/account/tickets/redeem", {
      token: neoToken,
      method: "POST",
      body: { code: acceptance.ticketCode }
    });
    expect(duplicate.status).toBe(400);
    expect(recordOf(duplicate.body)?.code).toBe("INVALID_TICKET_CODE");

    await session.page.reload();
    await expect
      .poll(() =>
        session.page.evaluate(() => document.documentElement.hasAttribute("data-ad-free"))
      )
      .toBe(true);
    const afterNeo = await assertEntitlementLevel(session.page, neoToken, 2);
    expect(afterNeo).toEqual(redeemedEntitlement);
    expect(activeAdFree(afterNeo)).toBe(true);
    await session.page.goto(siteUrl(acceptance, "neo", "/"));
    await expect(session.page.locator("html")).toHaveAttribute("data-ad-free", "");
    const neoUnitAfter = session.page.locator("ins.adsbygoogle");
    await expect(neoUnitAfter).toHaveCount(1);
    await expect(neoUnitAfter).toHaveAttribute("data-ad-slot", "000003");
    await expect(neoUnitAfter).toBeHidden();
    expect(session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(1);

    await session.page.reload();
    await expect(session.page.locator("html")).toHaveAttribute("data-ad-free", "");
    await expect(session.page.locator("ins.adsbygoogle")).toHaveCount(1);
    await expect(session.page.locator("ins.adsbygoogle")).toBeHidden();
    expect(session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(1);

    await session.page.goto(siteUrl(acceptance, "classic", "/settings"));
    const afterClassic = await assertEntitlementLevel(session.page, classicToken, 2);
    expect(afterClassic).toEqual(redeemedEntitlement);
    expect(activeAdFree(afterClassic)).toBe(true);
    await expect
      .poll(() =>
        session.page.evaluate(() => document.documentElement.hasAttribute("data-ad-free"))
      )
      .toBe(true);
    await session.page.goto(siteUrl(acceptance, "classic", "/"));
    await expect(session.page.locator("ins.adsbygoogle")).toHaveCount(0);
    expect(session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(1);
    assertContained(session.network);
  } finally {
    await session.close();
  }
});

test("[AC-P0-007] Poll votes reject malformed ballots and quota plus one, then replace votes", async ({
  browser
}) => {
  const acceptance = config();
  const session = await createBrowserSession(browser, acceptance, { viewport: mobileViewport });

  try {
    const bearer = captureBearer(session.page, acceptance.neo.origin);
    await signInNeo(session.page, acceptance, acceptance.users.vote, true);
    const token = await bearer.wait();

    const pollsResponse = await apiRequest(session.page, "/api/polls");
    expect(pollsResponse.status).toBe(200);
    const polls = recordsOf(recordOf(pollsResponse.body)?.polls);
    const poll = polls.find((candidate) => candidate.id === acceptance.pollId);
    expect(poll).not.toBeUndefined();
    if (!poll) throw new Error("The configured Test poll is unavailable");
    const options = recordsOf(poll.options);
    expect(options.length).toBeGreaterThanOrEqual(2);
    const firstOption = options[0]?.id;
    const replacementOption = options[1]?.id;
    expect(typeof firstOption).toBe("string");
    expect(typeof replacementOption).toBe("string");
    if (typeof firstOption !== "string" || typeof replacementOption !== "string") {
      throw new Error("The configured Test poll has invalid options");
    }
    const pollPath = `/api/account/votes/${encodeURIComponent(acceptance.pollId)}`;

    const priorResponse = await apiRequest(session.page, "/api/account/votes", { token });
    expect(priorResponse.status).toBe(200);
    const priorPoll = recordsOf(recordOf(priorResponse.body)?.polls).find(
      (candidate) => candidate.id === acceptance.pollId
    );
    const prior = recordOf(priorPoll?.votes) ?? {};
    const priorVotes = Object.fromEntries(
      Object.entries(prior).filter(
        (entry): entry is [string, number] => typeof entry[1] === "number"
      )
    );
    const allowance = priorPoll?.allowance;
    expect(typeof allowance).toBe("number");
    if (typeof allowance !== "number" || allowance < 1) {
      throw new Error("The Test vote identity must have at least one vote of allowance");
    }

    for (const invalidBody of [{}, { votes: null }, { votes: [] }]) {
      const malformed = await apiRequest(session.page, pollPath, {
        token,
        method: "PUT",
        body: invalidBody
      });
      expect(malformed.status).toBe(400);
      expect(recordOf(malformed.body)?.code).toBe("INVALID_VOTES");
      const afterMalformed = await apiRequest(session.page, "/api/account/votes", { token });
      expect(afterMalformed.status).toBe(200);
      const afterMalformedPoll = recordsOf(recordOf(afterMalformed.body)?.polls).find(
        (candidate) => candidate.id === acceptance.pollId
      );
      expect(recordOf(afterMalformedPoll?.votes) ?? {}).toEqual(priorVotes);
    }

    const firstVote = await apiRequest(session.page, pollPath, {
      token,
      method: "PUT",
      body: { votes: { [firstOption]: 1 } }
    });
    expect(firstVote.status).toBe(200);
    expect(recordOf(firstVote.body)?.votes).toEqual({ [firstOption]: 1 });
    const replacement = await apiRequest(session.page, pollPath, {
      token,
      method: "PUT",
      body: { votes: { [replacementOption]: 1 } }
    });
    expect(replacement.status).toBe(200);
    expect(recordOf(replacement.body)?.votes).toEqual({ [replacementOption]: 1 });

    const excessive = await apiRequest(session.page, pollPath, {
      token,
      method: "PUT",
      body: { votes: { [replacementOption]: allowance + 1 } }
    });
    expect(excessive.status).toBe(403);
    expect(recordOf(excessive.body)?.code).toBe("NOT_ENOUGH_VOTES");
    const afterRejectedVote = await apiRequest(session.page, "/api/account/votes", { token });
    expect(afterRejectedVote.status).toBe(200);
    const afterPoll = recordsOf(recordOf(afterRejectedVote.body)?.polls).find(
      (candidate) => candidate.id === acceptance.pollId
    );
    expect(recordOf(afterPoll?.votes)).toEqual({ [replacementOption]: 1 });
  } finally {
    assertContained(session.network);
    await session.close();
  }
});

test("[AC-P0-008] Supporter levels converge across sites and gate browser-local synthetic ads", async ({
  browser
}) => {
  test.setTimeout(480_000);
  const acceptance = config();
  const roles: ReadonlyArray<{
    readonly key: AcceptanceUserKey;
    readonly level: number;
    readonly activeAdFree: boolean;
    readonly expired?: boolean;
  }> = [
    { key: "ordinary", level: 0, activeAdFree: false },
    { key: "level1", level: 1, activeAdFree: false },
    { key: "expired", level: 0, activeAdFree: false, expired: true },
    { key: "level2", level: 2, activeAdFree: true },
    { key: "level3", level: 3, activeAdFree: true },
    { key: "level4", level: 4, activeAdFree: true }
  ];

  for (const role of roles) {
    const session = await createBrowserSession(browser, acceptance, {
      viewport: mobileViewport,
      syntheticAds: "filled"
    });
    const classicWatcher = watchEntitlements(session.page, acceptance.classic.origin);
    const neoWatcher = watchEntitlements(session.page, acceptance.neo.origin);
    try {
      const classicBearer = captureBearer(session.page, acceptance.classic.origin);
      await signIn(
        session.page,
        { origin: acceptance.classic.origin, path: "/settings" },
        siteUrl(acceptance, "classic", "/settings"),
        acceptance.users[role.key],
        acceptance,
        true
      );
      const classicToken = await classicBearer.wait();
      const classicEntitlement = await assertEntitlementLevel(
        session.page,
        classicToken,
        role.level
      );
      expect(activeAdFree(classicEntitlement)).toBe(role.activeAdFree);
      await expect.poll(classicWatcher.status).toBe(200);
      if (role.expired) {
        // The API excludes expired memberships from all active sources.
        expect(classicEntitlement).toEqual({
          level: 0,
          until: null,
          adFree: { until: null },
          sources: []
        });
      }

      const classicHomeResponses = classicWatcher.count();
      await openSignedInClassicHome(session.page, acceptance);
      await expect.poll(classicWatcher.count).toBeGreaterThan(classicHomeResponses);
      await expect.poll(classicWatcher.status).toBe(200);
      await expect
        .poll(() =>
          session.page.evaluate(() => document.documentElement.hasAttribute("data-ad-free"))
        )
        .toBe(role.activeAdFree);
      if (role.activeAdFree) {
        await expect(session.page.locator("html")).toHaveAttribute("data-ad-free", "");
        await expect(session.page.locator("ins.adsbygoogle")).toHaveCount(0);
        expect(session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(0);
      } else {
        const classicUnit = session.page.locator("ins.adsbygoogle");
        await expect(classicUnit).toHaveCount(1);
        await expect(classicUnit).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
        await expect(classicUnit).toHaveAttribute("data-ad-slot", "000001");
        await classicUnit.first().scrollIntoViewIfNeeded();
        await expect(classicUnit.first()).toBeVisible();
        await expect
          .poll(() => session.network.syntheticAdRequests(acceptance.classic.origin))
          .toBe(1);
        await expectSyntheticAdProcessed(session.page);
      }

      const neoBearer = captureBearer(session.page, acceptance.neo.origin);
      await signInNeo(session.page, acceptance, acceptance.users[role.key], false);
      const neoToken = await neoBearer.wait();
      const neoEntitlement = await assertEntitlementLevel(session.page, neoToken, role.level);
      expect(activeAdFree(neoEntitlement)).toBe(role.activeAdFree);
      expect(neoEntitlement).toEqual(classicEntitlement);
      await expect.poll(neoWatcher.status).toBe(200);
      const neoHomeResponses = neoWatcher.count();
      await session.page.goto(siteUrl(acceptance, "neo", "/"));
      await expect.poll(neoWatcher.count).toBeGreaterThan(neoHomeResponses);
      await expect.poll(neoWatcher.status).toBe(200);
      await expect
        .poll(() =>
          session.page.evaluate(() => document.documentElement.hasAttribute("data-ad-free"))
        )
        .toBe(role.activeAdFree);
      if (role.activeAdFree) {
        await expect(session.page.locator("html")).toHaveAttribute("data-ad-free", "");
        const neoUnit = session.page.locator("ins.adsbygoogle");
        await expect(neoUnit).toHaveCount(1);
        await expect(neoUnit).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
        await expect(neoUnit).toHaveAttribute("data-ad-slot", "000003");
        await expect(neoUnit).toBeHidden();
        expect(session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(0);
      } else {
        const neoUnit = session.page.locator("ins.adsbygoogle");
        await expect(neoUnit).toHaveCount(1);
        await expect(neoUnit).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
        await expect(neoUnit).toHaveAttribute("data-ad-slot", "000003");
        await neoUnit.first().scrollIntoViewIfNeeded();
        await expect(neoUnit.first()).toBeVisible();
        await expect.poll(() => session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(1);
        await expectSyntheticAdProcessed(session.page);
      }
      assertContained(session.network);
    } finally {
      classicWatcher.stop();
      neoWatcher.stop();
      await session.close();
    }
  }
});

test("[AC-P0-009] Pending and failed entitlement reads do not load synthetic ads", async ({
  browser
}) => {
  test.setTimeout(180_000);
  const acceptance = config();
  const pending = await createBrowserSession(browser, acceptance, {
    viewport: mobileViewport,
    syntheticAds: "filled"
  });
  const pendingWatcher = watchEntitlements(pending.page, acceptance.classic.origin);
  let homeReadPending = false;
  let releasePending: () => void = () => undefined;
  const pendingGate = new Promise<void>((resolve) => {
    releasePending = resolve;
  });

  try {
    await pending.context.route("**/api/account/entitlements", async (route) => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin !== acceptance.classic.origin) {
        await route.fallback();
        return;
      }
      if (new URL(route.request().frame().url()).pathname === "/") homeReadPending = true;
      await pendingGate;
      const until = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ level: 1, until, adFree: { until: null }, sources: [] })
      });
    });

    await signIn(
      pending.page,
      { origin: acceptance.classic.origin, path: "/settings" },
      siteUrl(acceptance, "classic", "/settings"),
      acceptance.users.level1,
      acceptance,
      true
    );
    await openSignedInClassicHome(pending.page, acceptance);
    await expect.poll(() => homeReadPending).toBe(true);
    await expect(pending.page.locator("ins.adsbygoogle")).toHaveCount(0);
    expect(pending.network.syntheticAdRequests(acceptance.classic.origin)).toBe(0);

    releasePending();
    await expect.poll(pendingWatcher.status).toBe(200);
    const pendingUnit = pending.page.locator("ins.adsbygoogle");
    await expect(pendingUnit).toHaveCount(1);
    await expect(pendingUnit).toHaveAttribute("data-ad-slot", "000001");
    await pendingUnit.scrollIntoViewIfNeeded();
    await expect(pendingUnit).toBeVisible();
    await expect.poll(() => pending.network.syntheticAdRequests(acceptance.classic.origin)).toBe(1);
    await expectSyntheticAdProcessed(pending.page);
    assertContained(pending.network);
  } finally {
    releasePending();
    pendingWatcher.stop();
    await pending.close();
  }

  const failed = await createBrowserSession(browser, acceptance, {
    viewport: mobileViewport,
    syntheticAds: "filled"
  });
  const failedWatcher = watchEntitlements(failed.page, acceptance.classic.origin);
  try {
    await failed.context.route("**/api/account/entitlements", async (route) => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin !== acceptance.classic.origin) {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ code: "test-lookup-failure" })
      });
    });
    await signIn(
      failed.page,
      { origin: acceptance.classic.origin, path: "/settings" },
      siteUrl(acceptance, "classic", "/settings"),
      acceptance.users.level1,
      acceptance,
      true
    );
    const failedHomeResponses = failedWatcher.count();
    await openSignedInClassicHome(failed.page, acceptance);
    await expect.poll(failedWatcher.count).toBeGreaterThan(failedHomeResponses);
    await expect.poll(failedWatcher.status).toBe(503);
    await expect(failed.page.locator("ins.adsbygoogle")).toHaveCount(0);
    expect(failed.network.syntheticAdRequests(acceptance.classic.origin)).toBe(0);
    assertContained(failed.network);
  } finally {
    failedWatcher.stop();
    await failed.close();
  }
});
