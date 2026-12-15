import sharp, { type OverlayOptions, type Sharp } from "sharp";
import {
  getSliceColumns,
  type DropShadow,
  type LayerColor,
  type LayerMask,
  type LayerSlice,
  type LayerSource,
  type PictureLayer,
  type PictureLayout,
  type PictureRegion
} from "../layout";
import { readStaticLayer } from "./static-layers";

/** Reads one remote layer from one region's bucket: its bytes, or null when it is not there. */
export type RemoteLayerFetcher = (
  request: Readonly<{ key: string; region: PictureRegion }>
) => Promise<Uint8Array | null>;

/** A remote layer is in none of its regions: the picture does not exist. */
export class PictureSourceMissingError extends Error {
  public constructor(key: string) {
    super(`No region has the layer ${key}.`);
    this.name = "PictureSourceMissingError";
  }
}

/**
 * Decoding stops at this many pixels, so a hostile or broken source cannot exhaust memory. It also
 * bounds the landscape card's `member_small` art, whose real size has not been measured.
 */
const MAX_INPUT_PIXELS = 2048 * 2048;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const CHANNELS = 4;
/** Lossy WebP with alpha, chosen to keep the frame's thin lines and the icons' edges clean. */
const WEBP_OPTIONS = { quality: 85, alphaQuality: 100, effort: 4 } as const;
/**
 * Lossy WebP without alpha for an opaque layout (the landscape card: large, photo-like art under
 * a frame with opaque corners), a little lower in quality since the art dominates its bytes.
 */
const OPAQUE_WEBP_OPTIONS = { quality: 82, effort: 4 } as const;

type RawImage = Readonly<{ data: Buffer; width: number; height: number }>;

/** Reads a remote layer once per render, however many layers draw it. */
type RemoteReader = (
  source: Extract<LayerSource, { kind: "remote" }>
) => Promise<Uint8Array | null>;

const createRemoteReader = (fetchRemoteLayer: RemoteLayerFetcher): RemoteReader => {
  const reads = new Map<string, Promise<Uint8Array | null>>();
  return (source) => {
    const id = `${source.regions.join(",")}|${source.key}`;
    let read = reads.get(id);
    if (read === undefined) {
      read = (async () => {
        for (const region of source.regions) {
          const bytes = await fetchRemoteLayer({ key: source.key, region });
          if (bytes !== null) return bytes;
        }
        return null;
      })();
      reads.set(id, read);
    }
    return read;
  };
};

/** The source's bytes, or null for an `optional` remote layer that no region has. */
const readSource = async (
  source: Extract<LayerSource, { kind: "static" | "remote" }>,
  readRemote: RemoteReader
): Promise<Uint8Array | null> => {
  if (source.kind === "static") return readStaticLayer(source.name);
  const bytes = await readRemote(source);
  if (bytes !== null || source.optional === true) return bytes;
  throw new PictureSourceMissingError(source.key);
};

const toRawImage = async (image: Sharp): Promise<RawImage> => {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

const decodeSource = (bytes: Uint8Array): Sharp =>
  sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS });

const fromRaw = (image: RawImage): Sharp =>
  sharp(image.data, { raw: { width: image.width, height: image.height, channels: CHANNELS } });

const blankImage = (width: number, height: number): RawImage => ({
  data: Buffer.alloc(width * height * CHANNELS),
  width,
  height
});

/** Copies `source` into `target` with its top-left corner at (left, top), cutting off what falls outside. */
const copyInto = (target: RawImage, source: RawImage, left: number, top: number): void => {
  const fromX = Math.max(0, -left);
  const toX = Math.min(source.width, target.width - left);
  if (toX <= fromX) return;
  for (let y = Math.max(0, -top); y < Math.min(source.height, target.height - top); y++) {
    source.data.copy(
      target.data,
      ((top + y) * target.width + left + fromX) * CHANNELS,
      (y * source.width + fromX) * CHANNELS,
      (y * source.width + toX) * CHANNELS
    );
  }
};

/** An image placed on the canvas: its top-left corner in canvas pixels. */
type PlacedImage = Readonly<{ image: RawImage; left: number; top: number }>;

/** Draws a horizontally sliced source into `width`×`height` pixels, `scale` canvas pixels each. */
const drawSliced = async (
  bytes: Uint8Array,
  slice: LayerSlice,
  boxWidth: number,
  width: number,
  height: number,
  scale: number
): Promise<RawImage> => {
  const { width: sourceWidth = 0, height: sourceHeight = 0 } = await decodeSource(bytes).metadata();
  const image = blankImage(width, height);
  for (const column of getSliceColumns(sourceWidth, slice, 0, boxWidth)) {
    const left = Math.round(column.x * scale);
    const columnWidth = Math.round((column.x + column.width) * scale) - left;
    if (columnWidth <= 0) continue;
    const sourceX = Math.min(sourceWidth - 1, Math.max(0, Math.floor(column.sourceX)));
    const part = await toRawImage(
      decodeSource(bytes)
        .extract({
          left: sourceX,
          top: 0,
          width: Math.min(sourceWidth - sourceX, Math.max(1, Math.round(column.sourceWidth))),
          height: sourceHeight
        })
        .resize(columnWidth, height, { fit: "fill" })
    );
    copyInto(image, part, left, 0);
  }
  return image;
};

/** Multiplies every pixel by `color`, as Unity's `Graphic.color` does. */
const tintImage = (image: RawImage, color: LayerColor): void => {
  const factors = [color.r / 255, color.g / 255, color.b / 255, color.alpha];
  for (let index = 0; index < image.data.length; index++) {
    image.data[index] = Math.round(image.data[index]! * factors[index % CHANNELS]!);
  }
};

/** Turns the image half a turn: the pixel order reversed. */
const rotateHalfTurn = (image: RawImage): RawImage => {
  const data = Buffer.alloc(image.data.length);
  const pixels = image.width * image.height;
  for (let index = 0; index < pixels; index++) {
    image.data.copy(
      data,
      (pixels - 1 - index) * CHANNELS,
      index * CHANNELS,
      (index + 1) * CHANNELS
    );
  }
  return { ...image, data };
};

/** Canvas pixels are drawn this many times finer for a box at fractional coordinates. */
const SUPERSAMPLING = 4;

type DrawnBox = Pick<PictureLayer, "x" | "y" | "width" | "height">;

const isPixelBox = (box: DrawnBox): boolean =>
  [box.x, box.y, box.width, box.height].every(Number.isInteger);

/**
 * The box a `native` layer covers: the source's own size, centred on the layer box's centre and
 * moved by the offset for the source's width.
 */
const getNativeBox = async (
  layer: DrawnBox & Pick<PictureLayer, "nativeOffsets">,
  bytes: Uint8Array
): Promise<DrawnBox> => {
  const { width = 0, height = 0 } = await decodeSource(bytes).metadata();
  const offset = layer.nativeOffsets?.find((entry) => entry.width === width);
  return {
    x: layer.x + layer.width / 2 + (offset?.dx ?? 0) - width / 2,
    y: layer.y + layer.height / 2 + (offset?.dy ?? 0) - height / 2,
    width,
    height
  };
};

/**
 * Fits a source into its box and places it: on whole pixels directly, at a fractional box drawn
 * `SUPERSAMPLING` times finer, moved by its fraction, then scaled down to whole pixels.
 */
const drawSource = async (
  layer: Pick<
    PictureLayer,
    "x" | "y" | "width" | "height" | "fit" | "slice" | "rotate" | "tint" | "nativeOffsets"
  >,
  bytes: Uint8Array
): Promise<PlacedImage> => {
  const box = layer.fit === "native" ? await getNativeBox(layer, bytes) : layer;
  const scale = isPixelBox(box) ? 1 : SUPERSAMPLING;
  const width = Math.max(1, Math.round(box.width * scale));
  const height = Math.max(1, Math.round(box.height * scale));
  let image: RawImage;
  if (layer.fit === "slice") {
    image = await drawSliced(
      bytes,
      layer.slice ?? { left: 0, right: 0 },
      box.width,
      width,
      height,
      scale
    );
  } else {
    image = await toRawImage(
      decodeSource(bytes).resize(width, height, {
        fit: layer.fit === "native" ? "fill" : layer.fit,
        background: TRANSPARENT
      })
    );
  }
  if (layer.tint !== undefined) tintImage(image, layer.tint);
  if (layer.rotate === 180) image = rotateHalfTurn(image);
  if (scale === 1) return { image, left: box.x, top: box.y };

  const left = Math.floor(box.x);
  const top = Math.floor(box.y);
  const fine = blankImage(
    (Math.ceil(box.x + box.width) - left) * scale,
    (Math.ceil(box.y + box.height) - top) * scale
  );
  copyInto(fine, image, Math.round((box.x - left) * scale), Math.round((box.y - top) * scale));
  return {
    image: await toRawImage(
      fromRaw(fine).resize(fine.width / scale, fine.height / scale, {
        fit: "fill",
        kernel: "linear"
      })
    ),
    left,
    top
  };
};

/** The layer's image at its place, or null for a missing `optional` layer. */
const drawLayerImage = async (
  layer: PictureLayer,
  readRemote: RemoteReader
): Promise<PlacedImage | null> => {
  const { source } = layer;
  if (source.kind === "solid") {
    const image = await toRawImage(
      sharp({
        create: {
          width: layer.width,
          height: layer.height,
          channels: CHANNELS,
          background: source.color
        }
      })
    );
    return { image, left: layer.x, top: layer.y };
  }
  const bytes = await readSource(source, readRemote);
  return bytes === null ? null : drawSource(layer, bytes);
};

/** The opacity the layer's masks leave at each canvas pixel, row by row. */
const drawMaskAlpha = async (
  masks: readonly LayerMask[],
  width: number,
  height: number
): Promise<Float32Array> => {
  const alpha = new Float32Array(width * height).fill(1);
  for (const mask of masks) {
    const placed = await drawSource(mask, readStaticLayer(mask.source.name));
    const plane = blankImage(width, height);
    copyInto(plane, placed.image, placed.left, placed.top);
    for (let index = 0; index < alpha.length; index++) {
      alpha[index]! *= plane.data[index * CHANNELS + CHANNELS - 1]! / 255;
    }
  }
  return alpha;
};

/** Multiplies the image's alpha by the masks'; outside the canvas nothing shows. */
const applyMasks = (
  placed: PlacedImage,
  alpha: Float32Array,
  canvasWidth: number,
  canvasHeight: number
): void => {
  const { image, left, top } = placed;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const canvasX = left + x;
      const canvasY = top + y;
      const inside =
        canvasX >= 0 && canvasX < canvasWidth && canvasY >= 0 && canvasY < canvasHeight;
      const index = (y * image.width + x) * CHANNELS + CHANNELS - 1;
      image.data[index] = inside
        ? Math.round(image.data[index]! * alpha[canvasY * canvasWidth + canvasX]!)
        : 0;
    }
  }
};

/** The part of a placed image inside `width`×`height` from the origin, or null when none is. */
const clipToCanvas = (placed: PlacedImage, width: number, height: number): PlacedImage | null => {
  const { image, left, top } = placed;
  if (left >= 0 && top >= 0 && left + image.width <= width && top + image.height <= height) {
    return placed;
  }
  const clipLeft = Math.max(0, left);
  const clipTop = Math.max(0, top);
  const clipWidth = Math.min(width, left + image.width) - clipLeft;
  const clipHeight = Math.min(height, top + image.height) - clipTop;
  if (clipWidth <= 0 || clipHeight <= 0) return null;
  const clipped = blankImage(clipWidth, clipHeight);
  copyInto(clipped, image, left - clipLeft, top - clipTop);
  return { image: clipped, left: clipLeft, top: clipTop };
};

const getShadowPadding = (shadow: DropShadow): number => Math.ceil(shadow.sigma * 3);

/** Room around the canvas for shadows that fall outside their layer's box. */
const getCanvasMargin = (layout: PictureLayout): number =>
  Math.max(
    0,
    ...layout.layers.flatMap((layer) =>
      layer.shadows.map(
        (shadow) =>
          getShadowPadding(shadow) + Math.ceil(Math.max(Math.abs(shadow.dx), Math.abs(shadow.dy)))
      )
    )
  );

const toOverlay = (image: RawImage, left: number, top: number): OverlayOptions => ({
  input: image.data,
  raw: { width: image.width, height: image.height, channels: CHANNELS },
  left,
  top
});

/** A black copy of the image's alpha at `opacity`, blurred like CSS `drop-shadow()`. */
const drawShadow = async (
  image: RawImage,
  shadow: DropShadow,
  left: number,
  top: number
): Promise<OverlayOptions> => {
  const silhouette = Buffer.alloc(image.data.length);
  for (let index = CHANNELS - 1; index < image.data.length; index += CHANNELS) {
    silhouette[index] = Math.round(image.data[index]! * shadow.opacity);
  }
  const padding = getShadowPadding(shadow);
  const blurred = await toRawImage(
    sharp(silhouette, { raw: { width: image.width, height: image.height, channels: CHANNELS } })
      .extend({
        top: padding,
        bottom: padding,
        left: padding,
        right: padding,
        background: TRANSPARENT
      })
      .blur(shadow.sigma)
  );
  return toOverlay(
    blurred,
    Math.round(left - padding + shadow.dx),
    Math.round(top - padding + shadow.dy)
  );
};

const drawLayer = async (
  layer: PictureLayer,
  layout: PictureLayout,
  margin: number,
  readRemote: RemoteReader
): Promise<OverlayOptions[]> => {
  const drawn = await drawLayerImage(layer, readRemote);
  if (drawn === null) return [];
  if (layer.masks !== undefined && layer.masks.length > 0) {
    applyMasks(
      drawn,
      await drawMaskAlpha(layer.masks, layout.width, layout.height),
      layout.width,
      layout.height
    );
  }
  const placed = clipToCanvas(
    { image: drawn.image, left: drawn.left + margin, top: drawn.top + margin },
    layout.width + margin * 2,
    layout.height + margin * 2
  );
  if (placed === null) return [];
  const shadows = await Promise.all(
    layer.shadows.map((shadow) => drawShadow(placed.image, shadow, placed.left, placed.top))
  );
  return [...shadows, toOverlay(placed.image, placed.left, placed.top)];
};

/**
 * Draws a layout, bottom layer first, and encodes it as lossy WebP, with alpha unless the layout
 * is `opaque` (then any pixel left transparent becomes black). Layers are read and resized
 * concurrently; a remote layer is read from its regions in order, once however many layers draw
 * it.
 */
export const renderPicture = async (
  layout: PictureLayout,
  fetchRemoteLayer: RemoteLayerFetcher
): Promise<Uint8Array<ArrayBuffer>> => {
  const margin = getCanvasMargin(layout);
  const readRemote = createRemoteReader(fetchRemoteLayer);
  const layers = await Promise.all(
    layout.layers.map((layer) => drawLayer(layer, layout, margin, readRemote))
  );
  const canvas = await toRawImage(
    sharp({
      create: {
        width: layout.width + margin * 2,
        height: layout.height + margin * 2,
        channels: CHANNELS,
        background: TRANSPARENT
      }
    }).composite(layers.flat())
  );
  const picture = sharp(canvas.data, {
    raw: { width: canvas.width, height: canvas.height, channels: CHANNELS }
  }).extract({ left: margin, top: margin, width: layout.width, height: layout.height });
  const body = await (
    layout.opaque === true
      ? picture.flatten({ background: { r: 0, g: 0, b: 0 } }).webp(OPAQUE_WEBP_OPTIONS)
      : picture.webp(WEBP_OPTIONS)
  ).toBuffer();
  return new Uint8Array(body);
};
