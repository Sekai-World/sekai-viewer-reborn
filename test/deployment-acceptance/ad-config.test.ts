import { describe, expect, it, vi } from "vitest";
import {
  auxiliaryResource,
  classicAsset,
  configureSyntheticAdEnvironment,
  readClassicAsset
} from "./fixtures.js";

describe("Classic static gateway", () => {
  const origin = "https://classic-site-test.tailb18840.ts.net";
  const gateway = "https://swfs-s3-prod.tailb18840.ts.net";
  const chart = new URL("/sekai-music-charts/jp/0001/master.svg", gateway);
  const image = new URL("/sekai-jp-assets/character/face.webp", gateway);
  it("makes a fresh anonymous request and discards upstream cookies", async () => {
    const mock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("pixels", {
        headers: { "content-type": "image/webp", "set-cookie": "example=value" }
      })
    );
    try {
      const result = await readClassicAsset(image, "GET");
      expect(mock).toHaveBeenCalledWith(image, {
        method: "GET",
        credentials: "omit",
        redirect: "error",
        signal: expect.any(AbortSignal)
      });
      expect(result.headers).toEqual({
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        "access-control-allow-origin": origin,
        "cache-control": "no-store"
      });
      expect(result.contentType).toBe("image/webp");
      mock.mockResolvedValueOnce(new Response("not an image"));
      await expect(readClassicAsset(image, "GET")).rejects.toThrow("Unexpected static image type");
      mock.mockResolvedValueOnce(
        new Response("<svg/>", { headers: { "content-type": "image/svg+xml; charset=utf-8" } })
      );
      expect((await readClassicAsset(chart, "GET")).contentType).toBe("image/svg+xml");
      mock.mockResolvedValueOnce(
        new Response("<svg/>", { headers: { "content-type": "text/html" } })
      );
      await expect(readClassicAsset(chart, "GET")).rejects.toThrow("Unexpected static image type");
    } finally {
      mock.mockRestore();
    }
  });
  it("restricts static reads to Classic regional images and chart probes", () => {
    for (const region of ["jp", "en", "tc", "kr", "cn"]) {
      expect(
        classicAsset(
          new URL(`/sekai-${region}-assets/music/jacket.png`, gateway),
          "GET",
          "image",
          origin
        )
      ).toBe("GET");
    }
    expect(classicAsset(chart, "HEAD", "fetch", origin)).toBe("HEAD");
    expect(
      classicAsset(new URL("/sekai-jp-assets/music/a.mp3", gateway), "GET", "media", origin)
    ).toBe("skip-audio");
  });
  it("rejects credentials, queries, alternate origins, buckets, verbs and resource types", () => {
    for (const value of [
      image.href.replace("//", "//user@"),
      image.href.replace("https:", "http:"),
      image.href.replace(".net/", ".net.invalid/"),
      image.href + "?key=value",
      image.href.replace("jp-assets", "best-assets"),
      image.href.replace("face.webp", "%2Fface.webp"),
      image.href.replace("face.webp", "a.mp3")
    ]) {
      expect(classicAsset(new URL(value), "GET", "image", origin)).toBeNull();
    }
    expect(classicAsset(image, "GET", "image", origin.replace("classic", "neo"))).toBeNull();
    expect(classicAsset(image, "POST", "image", origin)).toBeNull();
    expect(classicAsset(image, "GET", "script", origin)).toBeNull();
    expect(classicAsset(chart, "GET", "fetch", origin)).toBeNull();
    expect(classicAsset(chart, "GET", "image", origin)).toBe("GET");
    expect(classicAsset(chart, "GET", "script", origin)).toBeNull();
    expect(classicAsset(chart, "GET", "document", origin)).toBeNull();
    expect(
      classicAsset(new URL("/sekai-jp-assets/preview.svg", gateway), "GET", "image", origin)
    ).toBeNull();
  });
});

describe("auxiliary browser traffic", () => {
  const image = "https://seaweedfs-s3-test.tailb18840.ts.net/image.webp";
  const dictionary = "https://i18n-json.sekai.best/en/card.json";

  it("keeps Test SVG lookups separate from blocked audio preloads", () => {
    const svg = new URL("/art.svg", image);
    const audio = new URL("/sample.mp3", image);
    expect(auxiliaryResource(svg, "HEAD", "fetch")).toBe("test-image");
    expect(auxiliaryResource(svg, "GET", "fetch")).toBeNull();
    expect(auxiliaryResource(audio, "HEAD", "fetch")).toBeNull();
    expect(auxiliaryResource(new URL("/art.svg", dictionary), "HEAD", "fetch")).toBeNull();
    expect(auxiliaryResource(audio, "GET", "media")).toBe("skip-audio");
    expect(auxiliaryResource(audio, "GET", "fetch")).toBeNull();
    expect(auxiliaryResource(svg, "GET", "script")).toBeNull();
    expect(auxiliaryResource(svg, "POST", "fetch")).toBeNull();
    expect(auxiliaryResource(new URL("/art.svg", dictionary), "GET", "fetch")).toBeNull();
  });

  it("only admits Test images and local dictionary fallback", () => {
    expect(auxiliaryResource(new URL(image), "GET", "image")).toBe("test-image");
    expect(auxiliaryResource(new URL(dictionary), "GET", "fetch")).toBe("dictionary-fallback");
    for (const value of [image, dictionary]) {
      expect(auxiliaryResource(new URL(value), "GET", "script")).toBeNull();
      for (const type of ["image", "fetch"]) {
        expect(auxiliaryResource(new URL(value), "POST", type)).toBeNull();
        expect(
          auxiliaryResource(new URL(value.replace("https:", "http:")), "GET", type)
        ).toBeNull();
        expect(auxiliaryResource(new URL(value.replace("//", "//user@")), "GET", type)).toBeNull();
        expect(
          auxiliaryResource(
            new URL(value.replace("/image", ".invalid/image").replace("/en/", ".invalid/en/")),
            "GET",
            type
          )
        ).toBeNull();
      }
    }
  });
});

const classicHtml = (
  ads = `
  PUBLIC_ADSENSE_CLIENT: "",
  PUBLIC_ADSENSE_SLOT_HOME: "",
  PUBLIC_ADSENSE_SLOT_DETAIL: ""
`
) =>
  `<script>const __sveltekit_ab12 = { base: "", env: { ${ads}, PUBLIC_OIDC_CLIENT_ID: "sekai-viewer-test" }, appTemplate: "<div></div>" };</script>`;

const neoHtml = (
  ads = `
  PUBLIC_ADSENSE_CLIENT: "",
  PUBLIC_ADSENSE_SLOT_NOW: "",
  PUBLIC_ADSENSE_SLOT_LIST: "",
  PUBLIC_ADSENSE_SLOT_DETAIL: ""
`
) =>
  `<script>const __sveltekit_neo34 = { base: "", env: { ${ads} }, appTemplate: "<div></div>" };</script>`;

describe("browser-local synthetic ad environment", () => {
  it("keeps the original deployment settings blank when synthetic ads are disabled", () => {
    const source = classicHtml();
    expect(configureSyntheticAdEnvironment(source, "classic", false)).toBe(source);
  });

  it("changes only the unique blank Classic ad fields in the browser HTML", () => {
    const patched = configureSyntheticAdEnvironment(classicHtml(), "classic", "filled");
    expect(patched).toContain('PUBLIC_ADSENSE_CLIENT: "ca-pub-0000000000"');
    expect(patched).toContain('PUBLIC_ADSENSE_SLOT_HOME: "000001"');
    expect(patched).toContain('PUBLIC_ADSENSE_SLOT_DETAIL: "000002"');
    expect(patched).toContain('PUBLIC_OIDC_CLIENT_ID: "sekai-viewer-test"');
  });

  it("supports the distinct Neo now, list and detail variables", () => {
    const patched = configureSyntheticAdEnvironment(neoHtml(), "neo", "unfilled");
    expect(patched).toContain('PUBLIC_ADSENSE_CLIENT: "ca-pub-0000000000"');
    expect(patched).toContain('PUBLIC_ADSENSE_SLOT_NOW: "000003"');
    expect(patched).toContain('PUBLIC_ADSENSE_SLOT_LIST: "000004"');
    expect(patched).toContain('PUBLIC_ADSENSE_SLOT_DETAIL: "000005"');
  });

  it("rejects missing, duplicate or already-configured deployment ad values", () => {
    const missing = classicHtml().replace('PUBLIC_ADSENSE_SLOT_HOME: "",', "");
    const duplicate = classicHtml().replace(
      'PUBLIC_ADSENSE_SLOT_HOME: "",',
      'PUBLIC_ADSENSE_SLOT_HOME: "", PUBLIC_ADSENSE_SLOT_HOME: "",'
    );
    const configured = classicHtml().replace(
      'PUBLIC_ADSENSE_SLOT_HOME: ""',
      'PUBLIC_ADSENSE_SLOT_HOME: "configured"'
    );
    expect(() => configureSyntheticAdEnvironment(missing, "classic", "filled")).toThrow();
    expect(() => configureSyntheticAdEnvironment(duplicate, "classic", "filled")).toThrow();
    expect(() => configureSyntheticAdEnvironment(configured, "classic", "filled")).toThrow();
  });
});
