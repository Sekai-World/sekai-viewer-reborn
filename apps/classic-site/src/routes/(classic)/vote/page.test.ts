import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import VotePage from "./+page.svelte";

vi.mock("#classic/account/account.svelte.js", () => ({
  account: { enabled: true, profile: { sub: "one" } }
}));
vi.mock("#classic/account/supporter.svelte.js", () => ({
  supporter: { level: 2, as: (ask: (token: string) => unknown) => ask("token") },
  problemKey: () => "support.ticket.problem.other",
  problemOf: () => ""
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/vote"));
  return {
    getClassicText: () => ({ locale: "ja-JP", t, tf: runtime.createClassicFormatter("ja-JP", t) })
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it("localizes polls, limits the draft and sends a replacement with the account token", async () => {
  const poll = {
    id: "poll",
    title: { en: "Title", ja: "質問" },
    opensAt: "2000-01-01",
    closesAt: "2099-01-01",
    options: [{ id: "a", text: { en: "Option A" }, votes: 1 }]
  };
  const mine = { id: "poll", allowance: 2, votes: { a: 1 } };
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === "/classic/api/polls") return Response.json({ polls: [poll] });
    if (path === "/classic/api/account/votes") return Response.json({ polls: [mine] });
    if (path === "/classic/api/account/votes/poll" && init?.method === "PUT")
      return Response.json({ ...mine, votes: { a: 2 } });
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", request);
  render(VotePage);
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/classic/api/account/votes",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ authorization: "Bearer token" })
      })
    )
  );
  expect(await screen.findByRole("heading", { name: "質問" })).toBeTruthy();
  expect(screen.getByText("Option A")).toBeTruthy();
  const more = await screen.findByRole<HTMLButtonElement>("button", { name: "One vote more" });
  await fireEvent.click(more);
  expect(more.disabled).toBe(true);
  await fireEvent.click(screen.getByRole("button", { name: "Change my votes" }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/classic/api/account/votes/poll",
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({ authorization: "Bearer token" }),
        body: JSON.stringify({ votes: { a: 2 } })
      })
    )
  );
  expect(await screen.findByText(/2 votes/)).toBeTruthy();
});
