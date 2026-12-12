import { describe, expect, it, vi } from "vitest";
import packageJson from "../../package.json";
import { load } from "../routes/+layout.server";

describe("content-site layout server load", () => {
  it("returns the same data for every visitor and reads no cookie", async () => {
    const cookies = { get: vi.fn(() => "kr") };
    const fetch = vi.fn();

    expect(await load({ cookies, fetch } as unknown as Parameters<typeof load>[0])).toEqual({
      siteVersion: packageJson.version
    });
    expect(cookies.get).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
