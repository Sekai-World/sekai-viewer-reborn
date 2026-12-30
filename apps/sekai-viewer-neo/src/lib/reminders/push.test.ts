import { describe, expect, it, vi } from "vitest";
import { storePushText } from "./push.js";
import { PUSH_TEXT_CACHE, PUSH_TEXT_URL } from "./push-message.js";
describe("storePushText", () => {
  it("keeps the strings the language has", async () => {
    const put = vi.fn(async () => undefined);
    const storage = { open: vi.fn(async () => ({ put })) } as unknown as CacheStorage;
    await storePushText(
      (key) => (key === "reminders.live.title" ? "バーチャルライブ" : key),
      storage
    );
    expect(storage.open).toHaveBeenCalledWith(PUSH_TEXT_CACHE);
    const [url, response] = put.mock.calls[0] as unknown as [string, Response];
    expect(url).toBe(PUSH_TEXT_URL);
    expect(await response.json()).toEqual({ "reminders.live.title": "バーチャルライブ" });
  });
});
