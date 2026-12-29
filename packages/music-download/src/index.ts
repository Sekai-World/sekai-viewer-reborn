/** Bump v when changing the tag writer or trimming rules. Keep every file variant in the URL. */
export type DownloadOptions = {
  format: string;
  vocalId: string;
  mode: "short" | "long";
  trim: boolean;
  spoiler: boolean;
};

const version = "1";
const shouldTrim = (options: DownloadOptions) =>
  options.mode === "long" && options.format !== "flac" && options.trim;

export const musicDownloadFile = (options: DownloadOptions): string => {
  const trim = shouldTrim(options) ? "-trim" : "";
  const spoiler = options.spoiler ? "-spoiler" : "";
  return `v${version}-${options.vocalId}-${options.mode}${trim}${spoiler}.${options.format}`;
};

export function queryForMusicFile(file: string): string | null {
  const match = /^v\d+-([1-9]\d*)-(long|short)(-trim)?(-spoiler)?\.(mp3|flac|wav)$/.exec(file);
  if (!match) return null;
  const [, vocalId, mode, trim, spoiler, format] = match;
  if (!vocalId || !format || (mode !== "long" && mode !== "short")) return null;
  const options: DownloadOptions = { vocalId, format, mode, trim: !!trim, spoiler: !!spoiler };
  return musicDownloadFile(options) === file ? musicDownloadQuery(options) : null;
}

export const musicDownloadQuery = (options: DownloadOptions): string =>
  new URLSearchParams({
    v: version,
    format: options.format,
    vocalId: options.vocalId,
    mode: options.mode,
    ...(shouldTrim(options) ? { trim: "1" } : {}),
    ...(options.spoiler ? { spoiler: "true" } : {})
  }).toString();

/** Count transferred bytes even when a CDN supplies the entire response. */
export function readMusicDownload(
  response: Response,
  progress: (percent: number) => void
): Promise<Blob> {
  const size = Number(response.headers.get("content-length"));
  if (!response.body || !Number.isFinite(size) || size <= 0) return response.blob();
  let received = 0;
  const stream = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        progress(Math.min(100, (received * 100) / size));
        controller.enqueue(chunk);
      }
    })
  );
  return new Response(stream, { headers: response.headers }).blob();
}
