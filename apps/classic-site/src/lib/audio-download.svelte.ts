// Tagged audio downloads: the download endpoint writes the title, artist and cover into the file
// with byte progress for cacheable songs and server-sent events for task-based downloads.

export type AudioDownloadStageLabels = {
  preparing: string;
  fetchingAudio: string;
  fetchingCover: string;
  writingMetadata: string;
  finalizing: string;
  ready: string;
  failed: string;
  cancelled: string;
};

type ProgressSnapshot = { state: string; progress: number; detail: string };

/** The stage text for a progress snapshot's `detail` (unknown details are shown as they are). */
export const audioDownloadStageText = (detail: string, labels: AudioDownloadStageLabels): string =>
  ({
    preparing: labels.preparing,
    "fetching-audio": labels.fetchingAudio,
    "fetching-cover": labels.fetchingCover,
    "writing-metadata": labels.writingMetadata,
    finalizing: labels.finalizing,
    ready: labels.ready,
    failed: labels.failed,
    cancelled: labels.cancelled
  })[detail] ?? detail;

/** The file name from a `Content-Disposition` header (RFC 5987 form first), else `fallback`. */
export const fileNameFromDisposition = (disposition: string | null, fallback: string): string => {
  const value = disposition ?? "";
  const encoded = value.split("filename*=UTF-8''")[1]?.split(";")[0];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Fall through to the plain name.
    }
  }
  return value.split('filename="')[1]?.split('"')[0] ?? fallback;
};

export { musicDownloadFile, musicDownloadQuery } from "./music-download.js";

const withTaskId = (href: string, taskId: string): string => {
  const url = new URL(href, window.location.href);
  url.searchParams.set("taskId", taskId);
  return url.toString();
};

const newTaskId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export class AudioDownload {
  active = $state(false);
  /** 0 to 100, from the response body or progress stream. */
  progress = $state(0);
  /** The latest stage (`preparing`, `fetching-audio`, ...); empty before the first event. */
  detail = $state("");

  #source: EventSource | null = null;
  #request: AbortController | null = null;

  /**
   * Without a progress endpoint, keep the URL stable across downloads. Save the
   * file. Resolves to false when the download failed; a second call while one runs is ignored.
   */
  run = async (
    href: string,
    progressHref: string | null,
    fallbackName: string
  ): Promise<boolean> => {
    if (this.active) return true;
    const request = new AbortController();
    this.#request = request;
    this.active = true;
    this.progress = 0;
    this.detail = "preparing";
    if (progressHref) {
      const taskId = newTaskId();
      this.#listen(progressHref, taskId);
      href = withTaskId(href, taskId);
    }
    try {
      const response = await fetch(href, { signal: request.signal });
      if (!response.ok) throw new Error(`Download failed: ${response.status}`);
      const blob = await (progressHref ? response.blob() : this.#readFile(response));
      if (request.signal.aborted) return true;
      const name = fileNameFromDisposition(
        response.headers.get("content-disposition"),
        fallbackName
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return true;
    } catch {
      // A download abandoned through `dispose` is not a failure to report.
      return request.signal.aborted;
    } finally {
      if (this.#request === request) this.#stop();
    }
  };

  async #readFile(response: Response): Promise<Blob> {
    this.detail = "fetching-audio";
    const size = Number(response.headers.get("content-length"));
    if (!response.body || !Number.isFinite(size) || size <= 0) return response.blob();
    let received = 0;
    const stream = response.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform: (chunk, controller) => {
          received += chunk.byteLength;
          this.progress = Math.min(100, (received * 100) / size);
          controller.enqueue(chunk);
        }
      })
    );
    return new Response(stream, { headers: response.headers }).blob();
  }

  /**
   * Abandons the download in progress and closes its progress stream. The component that owns
   * this download calls it when it is destroyed, so leaving the page ends both.
   */
  dispose = (): void => {
    this.#request?.abort();
    this.#stop();
  };

  #stop(): void {
    this.#source?.close();
    this.#source = null;
    this.#request = null;
    this.active = false;
    this.progress = 0;
    this.detail = "";
  }

  #listen(progressHref: string, taskId: string): void {
    this.#source?.close();
    this.#source = null;
    if (typeof EventSource === "undefined") return;
    let source: EventSource;
    try {
      source = new EventSource(withTaskId(progressHref, taskId));
    } catch {
      // Without a progress stream the download still runs; only the stage text stays put.
      return;
    }
    this.#source = source;
    source.onmessage = (event: MessageEvent<string>) => {
      try {
        const snapshot = JSON.parse(event.data) as ProgressSnapshot;
        this.progress = Math.max(0, Math.min(100, Number(snapshot.progress) || 0));
        if (snapshot.detail) this.detail = snapshot.detail;
        if (snapshot.state === "done" || snapshot.state === "error") source.close();
      } catch {
        // A malformed event leaves the last progress shown.
      }
    };
    source.onerror = () => source.close();
  }
}
