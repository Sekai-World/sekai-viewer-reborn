import { expect, test } from "@playwright/test";
import { readAcceptanceConfig } from "../config.js";
import {
  assertContained,
  createBrowserSession,
  siteUrl,
  syntheticAdState,
  SYNTHETIC_AD_CLIENT,
  SYNTHETIC_AD_SCRIPT_URL
} from "../fixtures.js";

const layoutViewport = (name: string) =>
  name === "chromium-1440" ? { width: 1440, height: 900 } : { width: 390, height: 844 };

const expectTestNetworkPermissions = async (page: import("@playwright/test").Page) => {
  const states = await page.evaluate(() =>
    Promise.all(
      ["local-network", "loopback-network"].map(async (name) => {
        const permission = await navigator.permissions.query({ name: name as PermissionName });
        return permission.state;
      })
    )
  );
  expect(states).toEqual(["granted", "denied"]);
};

const expectSyntheticAdProcessed = async (page: import("@playwright/test").Page) => {
  await expect.poll(async () => (await syntheticAdState(page)).pushes).toBe(1);
  expect(await syntheticAdState(page)).toEqual({
    source: "sv-acceptance-ad-stub-v1",
    pushes: 1,
    scriptUrl: SYNTHETIC_AD_SCRIPT_URL
  });
};

test("[AC-P0-010] Guest home pages process real components with one browser-local synthetic push", async ({
  browser
}, testInfo) => {
  const acceptance = readAcceptanceConfig();
  const viewport = layoutViewport(testInfo.project.name);
  const session = await createBrowserSession(browser, acceptance, {
    viewport,
    syntheticAds: "filled"
  });

  try {
    await session.page.goto(siteUrl(acceptance, "classic", "/"));
    await expectTestNetworkPermissions(session.page);
    const classicUnits = session.page.locator("ins.adsbygoogle");
    await expect(classicUnits).toHaveCount(1);
    const classicUnit = classicUnits.first();
    await expect(classicUnit).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
    await expect(classicUnit).toHaveAttribute("data-ad-slot", "000001");
    await classicUnit.scrollIntoViewIfNeeded();
    await expect(classicUnit).toBeVisible();
    await expect.poll(() => session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(1);
    await expectSyntheticAdProcessed(session.page);

    const classicBox = await classicUnit.evaluate((unit) => {
      const bounds = unit.getBoundingClientRect();
      const placement = unit.closest("aside");
      return {
        width: bounds.width,
        height: bounds.height,
        maxWidth: placement ? Number.parseFloat(getComputedStyle(placement).maxWidth) : Number.NaN,
        fixed: getComputedStyle(unit).position === "fixed"
      };
    });
    expect(classicBox.width).toBeLessThanOrEqual(728);
    expect(classicBox.maxWidth).toBeLessThanOrEqual(728);
    expect(classicBox.height).toBe(viewport.width < 768 ? 50 : 90);
    expect(classicBox.fixed).toBe(false);

    await session.page.goto(siteUrl(acceptance, "neo", "/"));
    await expectTestNetworkPermissions(session.page);
    const neoUnits = session.page.locator("ins.adsbygoogle");
    await expect(neoUnits).toHaveCount(1);
    await expect(neoUnits.first()).toHaveAttribute("data-ad-client", SYNTHETIC_AD_CLIENT);
    await expect(neoUnits.first()).toHaveAttribute("data-ad-slot", "000003");
    await neoUnits.first().scrollIntoViewIfNeeded();
    await expect(neoUnits.first()).toBeVisible();
    await expect.poll(() => session.network.syntheticAdRequests(acceptance.neo.origin)).toBe(1);
    await expectSyntheticAdProcessed(session.page);
    expect(session.network.syntheticAdRecords()).toEqual([
      {
        url: SYNTHETIC_AD_SCRIPT_URL,
        initiatorOrigin: acceptance.classic.origin,
        referrerOrigin: acceptance.classic.origin
      },
      {
        url: SYNTHETIC_AD_SCRIPT_URL,
        initiatorOrigin: acceptance.neo.origin,
        referrerOrigin: acceptance.neo.origin
      }
    ]);
    assertContained(session.network);
  } finally {
    await session.close();
  }
});

test("[AC-P0-011] A real Classic ad component collapses on a synthetic unfilled status", async ({
  browser
}, testInfo) => {
  const acceptance = readAcceptanceConfig();
  const session = await createBrowserSession(browser, acceptance, {
    viewport: layoutViewport(testInfo.project.name),
    syntheticAds: "unfilled"
  });

  try {
    await session.page.goto(siteUrl(acceptance, "classic", "/"));
    const unit = session.page.locator("ins.adsbygoogle");
    await expect(unit).toHaveCount(1);
    await unit.scrollIntoViewIfNeeded();
    await expect.poll(() => session.network.syntheticAdRequests(acceptance.classic.origin)).toBe(1);
    await expectSyntheticAdProcessed(session.page);
    await expect(unit).toHaveAttribute("data-ad-status", "unfilled");
    await expect(unit.locator("xpath=..")).toBeHidden();
    assertContained(session.network);
  } finally {
    await session.close();
  }
});

test("[AC-P0-012] Neo home exposes responsive navigation and marks the active route", async ({
  browser
}, testInfo) => {
  const acceptance = readAcceptanceConfig();
  const session = await createBrowserSession(browser, acceptance, {
    viewport: layoutViewport(testInfo.project.name)
  });

  try {
    await session.page.goto(siteUrl(acceptance, "neo", "/"));

    // Both Dock and SideNav expose the current destinations through an accessible nav landmark.
    const navigation = session.page
      .locator("nav[aria-label]:visible")
      .filter({ has: session.page.locator('a[href="/library"]:visible') });
    await expect(navigation).toHaveCount(1);
    await expect(navigation).toBeVisible();
    for (const path of ["/", "/library", "/characters", "/me"]) {
      await expect(navigation.locator(`a[href="${path}"]:visible`)).toHaveCount(1);
    }
    await expect(navigation.locator('a[href="/"]:visible')).toHaveAttribute("aria-current", "page");
    await expect(session.page.getByRole("button", { name: "Customize Home" })).toHaveCount(1);

    await navigation.locator('a[href="/characters"]:visible').click();
    await expect(session.page).toHaveURL(new URL("/characters", acceptance.neo.origin).href);
    await expect(navigation.locator('a[href="/characters"]:visible')).toHaveAttribute(
      "aria-current",
      "page"
    );
    assertContained(session.network);
  } finally {
    await session.close();
  }
});
