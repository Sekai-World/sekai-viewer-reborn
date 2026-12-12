import { afterEach, describe, expect, it, vi } from "vitest";

const publicEnv = vi.hoisted(() => ({ PUBLIC_SEKAI_I18N_BASE_URL: "" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PUBLIC_SEKAI_I18N_BASE_URL() {
    return publicEnv.PUBLIC_SEKAI_I18N_BASE_URL;
  }
}));

const importHeadScript = async () => {
  vi.resetModules();
  return import("./head-script");
};

const template = (placeholders: {
  I18N_BASE_URL_PLACEHOLDER: string;
  I18N_NAMESPACES_PLACEHOLDER: string;
}) =>
  `<script>const baseUrl = "${placeholders.I18N_BASE_URL_PLACEHOLDER}"; const namespaces = "${placeholders.I18N_NAMESPACES_PLACEHOLDER}";</script>`;

afterEach(() => {
  publicEnv.PUBLIC_SEKAI_I18N_BASE_URL = "";
});

describe("fillI18nHeadScript", () => {
  it("writes the route's namespaces and the default dictionary host", async () => {
    const headScript = await importHeadScript();

    expect(headScript.fillI18nHeadScript(template(headScript), "/gacha/jp/1")).toBe(
      '<script>const baseUrl = "https://sekai-world.github.io/sekai-i18n-reborn"; const namespaces = "shared,common,gacha,error,server";</script>'
    );
  });

  it("writes the configured host as a safe script string", async () => {
    publicEnv.PUBLIC_SEKAI_I18N_BASE_URL = 'https://i18n.test/a"</script>$&/ ';
    const headScript = await importHeadScript();

    expect(headScript.fillI18nHeadScript(template(headScript), "/stamps/jp")).toBe(
      String.raw`<script>const baseUrl = "https://i18n.test/a\"\u003c/script>$&"; const namespaces = "shared,common,stamp,error";</script>`
    );
  });

  it("leaves chunks without the placeholders untouched", async () => {
    const { fillI18nHeadScript } = await importHeadScript();
    const chunk = "<div>streamed data</div>";

    expect(fillI18nHeadScript(chunk, "/")).toBe(chunk);
  });
});

describe("createI18nHeadScriptTransform", () => {
  it("fills the head script once and passes later chunks through", async () => {
    const headScript = await importHeadScript();
    const transform = headScript.createI18nHeadScriptTransform("/comics/jp");
    const later = `<div>${headScript.I18N_NAMESPACES_PLACEHOLDER}</div>`;

    expect(transform({ html: "<!doctype html>" })).toBe("<!doctype html>");
    expect(transform({ html: template(headScript) })).toContain(
      'const namespaces = "shared,common,comic,error"'
    );
    expect(transform({ html: later })).toBe(later);
  });
});
