import { prepareMusicDownload, writeMusicTags } from "@platform/music-download/server";
import { error, type RequestEvent } from "@sveltejs/kit";
import { supportedRegions } from "#content/lib/domain/regions.js";
import { isPageCacheEnabled } from "#content/lib/server/page-cache.js";
import { _downloadMusic } from "#content/routes/music/[region]/[id]/download/+server.js";

// Classic keeps its existing master-data and asset transport, WAV writer and legacy SSE tasks.
export function download(event: RequestEvent<{ region: string; id: string; file?: string }>) {
  const plan = prepareMusicDownload(event, {
    regions: supportedRegions,
    edgeCache: isPageCacheEnabled()
  });
  if (!plan) error(404, "Not found");
  return _downloadMusic(
    { ...event, url: plan.url },
    plan.format === "wav" ? undefined : writeMusicTags,
    plan.finalize
  );
}
