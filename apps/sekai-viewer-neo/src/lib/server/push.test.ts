import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  SEKAI_API_BASE_URL: "https://api.test/api/" as string | undefined,
  PUSH_API_KEY: "push-secret" as string | undefined
}));
vi.mock("$app/env/private", () => env);

import { pushKey } from "./push.js";

beforeEach(() => {
  env.SEKAI_API_BASE_URL = "https://api.test/api/";
  env.PUSH_API_KEY = "push-secret";
});

describe("pushKey", () => {
  it("reads the key out of sekai-api's envelope", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ status: "success", data: { publicKey: "BAEC" } })
    );
    await expect(pushKey(fetch)).resolves.toEqual({ status: 200, body: { publicKey: "BAEC" } });
    expect(fetch).toHaveBeenCalledWith("https://api.test/push/key", expect.anything());
  });

  it("is unavailable without sekai-api or the push key", async () => {
    const fetch = vi.fn();
    env.PUSH_API_KEY = " ";
    await expect(pushKey(fetch)).resolves.toEqual({ status: 503 });
    env.PUSH_API_KEY = "push-secret";
    env.SEKAI_API_BASE_URL = undefined;
    await expect(pushKey(fetch)).resolves.toEqual({ status: 503 });
    expect(fetch).not.toHaveBeenCalled();
  });
});
