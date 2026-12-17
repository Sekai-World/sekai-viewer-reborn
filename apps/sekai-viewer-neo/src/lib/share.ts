// Share a link: the system share sheet where the browser has one, else copy it.

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

export const shareLink = async (title: string, url: string): Promise<ShareResult> => {
  const data = { title, url };
  if (typeof navigator.share === "function" && (navigator.canShare?.(data) ?? true)) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (error) {
      // Closing the sheet is not a failure; anything else falls back to copying.
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
};
