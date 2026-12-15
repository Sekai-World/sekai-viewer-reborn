import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp, { type Sharp } from "sharp";
// Embedded like the static layers, so the font travels inside the server bundle.
import fontDataUrl from "../assets/fonts/roboto-latin.woff2?inline";

/** The bundled Roboto is a variable font; Pango picks its bold instance by this name. */
const FONT = "Roboto Bold";
const BASE64_MARKER = ";base64,";
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

const escapeMarkup = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * Writes the embedded font to a private temporary directory, since sharp only reads a font from a
 * file. Unless the operator set `FONTCONFIG_FILE`, it also points fontconfig at an empty
 * configuration there: the container image has none (fontconfig would print an error on the first
 * text and could pick whatever system fonts exist), and with it the bundled font is the only one,
 * so every host draws the same text.
 */
const writeFontFile = async (): Promise<string> => {
  const start = fontDataUrl.indexOf(BASE64_MARKER);
  if (!fontDataUrl.startsWith("data:") || start < 0) {
    throw new Error("The text font was not embedded as a base64 data URL.");
  }
  const directory = await mkdtemp(join(tmpdir(), "image-composer-font-"));
  const fontFile = join(directory, "roboto-latin.woff2");
  await writeFile(fontFile, Buffer.from(fontDataUrl.slice(start + BASE64_MARKER.length), "base64"));
  if (process.env.FONTCONFIG_FILE === undefined) {
    const configFile = join(directory, "fonts.conf");
    await writeFile(
      configFile,
      `<?xml version="1.0"?>\n<fontconfig><cachedir>${escapeMarkup(join(directory, "cache"))}</cachedir></fontconfig>\n`
    );
    process.env.FONTCONFIG_FILE = configFile;
  }
  return fontFile;
};

let fontFile: Promise<string> | null = null;

/** The font's path, written once per process; a failed write is retried by the next text. */
const getFontFile = (): Promise<string> => {
  fontFile ??= writeFontFile().catch((error: unknown) => {
    fontFile = null;
    throw error;
  });
  return fontFile;
};

/**
 * One line of white text, `size` pixels to the em, on a transparent `width`×`height` image: from
 * the left edge, centred on the height, and shrunk to fit when it is larger.
 */
export const renderText = async (
  text: string,
  size: number,
  width: number,
  height: number
): Promise<Sharp> => {
  const fontfile = await getFontFile();
  // At 72 dpi a point is a pixel. The text image is as large as its ink.
  let image = await sharp({
    text: {
      text: `<span foreground="white">${escapeMarkup(text)}</span>`,
      font: `${FONT} ${size}`,
      fontfile,
      dpi: 72,
      rgba: true
    }
  })
    .png()
    .toBuffer({ resolveWithObject: true });
  if (image.info.width > width || image.info.height > height) {
    image = await sharp(image.data)
      .resize(width, height, { fit: "inside" })
      .png()
      .toBuffer({ resolveWithObject: true });
  }
  const top = Math.floor((height - image.info.height) / 2);
  return sharp(image.data).extend({
    top,
    bottom: height - image.info.height - top,
    left: 0,
    right: width - image.info.width,
    background: TRANSPARENT
  });
};
