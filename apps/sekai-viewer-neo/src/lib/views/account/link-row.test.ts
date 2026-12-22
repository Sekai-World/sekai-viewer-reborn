// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supporter = vi.hoisted(() => ({
  startPatreon: vi.fn(),
  sendCode: vi.fn(),
  finishCode: vi.fn(),
  unlink: vi.fn()
}));
vi.mock("#lib/account/supporter.svelte.js", () => ({
  supporter,
  problemOf: (error: Error) => error.message,
  problemKey: (code: string) => `problem ${code}`
}));
vi.mock("#lib/layers/controller.js", () => ({
  pageUrl: () => new URL("https://neo.test/library?cat=cards#x")
}));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ t: (key: string) => key, f: (key: string) => key })
}));

const { default: LinkRow } = await import("./LinkRow.svelte");

beforeEach(() => {
  for (const each of Object.values(supporter)) each.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("LinkRow", () => {
  it("sends a code, then links with it", async () => {
    render(LinkRow, { provider: "kofi", linked: false });
    await press("support.link Ko-fi");
    const email = screen.getByLabelText("support.link.email");
    await waitFor(() => expect(document.activeElement).toBe(email));
    await fireEvent.input(email, { target: { value: " a@b.test " } });
    await press("support.link.send");
    expect(supporter.sendCode).toHaveBeenCalledWith("kofi", "a@b.test");
    const code = await screen.findByLabelText("support.link.code");
    expect(screen.getByText("support.link.sent.kofi")).toBeTruthy();
    supporter.finishCode.mockRejectedValueOnce(new Error("INVALID_LINK_CODE"));
    await fireEvent.input(code, { target: { value: "123456" } });
    await press("support.link");
    expect((await screen.findByRole("alert")).textContent).toBe("problem INVALID_LINK_CODE");
    await press("support.link");
    const link = await screen.findByRole("button", { name: "support.link Ko-fi" });
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(supporter.finishCode).toHaveBeenLastCalledWith("kofi", "123456");
  });

  it("goes to Patreon from the page in view", async () => {
    render(LinkRow, { provider: "patreon", linked: false });
    await press("support.link Patreon");
    expect(supporter.startPatreon).toHaveBeenCalledWith("/library?cat=cards");
  });

  it("asks before it unlinks", async () => {
    render(LinkRow, { provider: "afdian", linked: true });
    await press("support.link.unlink support.afdian");
    expect(supporter.unlink).not.toHaveBeenCalled();
    supporter.unlink.mockRejectedValueOnce(new Error("x"));
    await press("support.link.unlink");
    expect((await screen.findByRole("alert")).textContent).toBe("support.link.problem.unlink");
    await press("support.link.unlink");
    expect(supporter.unlink).toHaveBeenLastCalledWith("afdian");
  });
});
