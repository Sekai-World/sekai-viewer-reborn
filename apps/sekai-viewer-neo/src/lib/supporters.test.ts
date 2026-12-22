import { describe, expect, it } from "vitest";
import type { SupporterLevel } from "./support/entitlements.js";
import { topSupporters, type SupporterSite } from "./supporters.js";

const tier = (
  title: string | null,
  level: SupporterLevel | null,
  names: string[],
  tips?: true
) => ({
  title,
  level,
  names,
  ...(tips ? { tips } : {})
});

describe("top supporters", () => {
  it("takes Patreon's highest tier with someone in it", () => {
    const sites: SupporterSite[] = [
      {
        site: "Patreon",
        tiers: [tier("Yay", 4, []), tier("Lucky", 3, ["A", "B"]), tier("Happy", 1, ["C"])]
      },
      { site: "Ko-fi", tiers: [tier("Gold", 4, ["K"]), tier(null, null, ["T"], true)] },
      { site: "afdian", tiers: [tier("Big", 4, ["F"])] }
    ];
    expect(topSupporters(sites)).toEqual({ title: "Lucky", names: ["A", "B"] });
  });

  it("is null without Patreon supporters", () => {
    expect(topSupporters([])).toBeNull();
    expect(topSupporters([{ site: "Ko-fi", tiers: [tier("Gold", 4, ["K"])] }])).toBeNull();
  });
});
