/** Bump v when changing the tag writer or trimming rules. Keep every file variant in the URL. */
export const musicDownloadQuery = (options: {
  format: string;
  vocalId: string;
  mode: "short" | "long";
  trim: boolean;
  spoiler: boolean;
}): string =>
  new URLSearchParams({
    v: "1",
    format: options.format,
    vocalId: options.vocalId,
    mode: options.mode,
    ...(options.mode === "long" && options.format !== "flac" && options.trim ? { trim: "1" } : {}),
    ...(options.spoiler ? { spoiler: "true" } : {})
  }).toString();
