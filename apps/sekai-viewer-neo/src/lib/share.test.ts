import { afterEach, describe, expect, it, vi } from "vitest";
import { shareLink } from "./share.js";

const stub = (nav: Partial<Navigator>): void => {
  vi.stubGlobal("navigator", nav);
};

describe("shareLink", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the share sheet when there is one", async () => {
    const share = vi.fn(async () => {});
    stub({ share, canShare: () => true });
    await expect(shareLink("Song", "https://x/a")).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Song", url: "https://x/a" });
  });

  it("treats closing the sheet as cancelled", async () => {
    const writeText = vi.fn(async () => {});
    stub({
      share: async () => {
        throw new DOMException("closed", "AbortError");
      },
      clipboard: { writeText } as unknown as Clipboard
    });
    await expect(shareLink("Song", "https://x/a")).resolves.toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the link without a share sheet", async () => {
    const writeText = vi.fn(async () => {});
    stub({ clipboard: { writeText } as unknown as Clipboard });
    await expect(shareLink("Song", "https://x/a")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith("https://x/a");
  });

  it("reports a failed copy", async () => {
    stub({
      clipboard: {
        writeText: async () => {
          throw new Error("denied");
        }
      } as unknown as Clipboard
    });
    await expect(shareLink("Song", "https://x/a")).resolves.toBe("failed");
  });
});
