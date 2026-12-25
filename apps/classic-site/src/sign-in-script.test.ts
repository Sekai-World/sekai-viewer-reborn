import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";
import html from "./app.html?raw";

const script = /<script id="classic-account">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

function visit(hash: string, pending = true) {
  const location = new URL(`https://classic.test/settings?region=en${hash}`);
  const replaceState = vi.fn();
  const setItem = vi.fn();
  runInNewContext(script, {
    location,
    history: { state: null, replaceState },
    sessionStorage: {
      getItem: (key: string) => (pending && key === "classic_auth_pending" ? "{}" : null),
      setItem
    }
  });
  return { replaceState, setItem, location };
}

it("keeps the OIDC answer in the originating tab before route reconciliation", () => {
  expect(html.indexOf('id="classic-account"')).toBeLessThan(
    html.indexOf("%sekai.i18n.head-script%")
  );
  const { setItem, replaceState, location } = visit("#state=example&code=example");
  expect(setItem).toHaveBeenCalledWith("classic_auth_answer", location.href);
  expect(replaceState).toHaveBeenCalledWith(null, "", "/settings?region=en");
});

it("leaves ordinary anchors and unsolicited sign-in responses alone", () => {
  for (const { setItem, replaceState } of [visit("#my-support"), visit("#state=s&code=c", false)]) {
    expect(setItem).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  }
});
