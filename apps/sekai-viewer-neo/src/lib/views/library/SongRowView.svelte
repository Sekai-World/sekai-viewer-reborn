<script lang="ts">
  import { musicAssetServer, unitColorByCode, type Region } from "@platform/sekai-domain";
  import { unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { SongRow } from "#lib/server/loaders/library.js";
  import ContentRow from "./ContentRow.svelte";
  import SpoilerRow from "./SpoilerRow.svelte";
  import { hiddenUntil } from "#lib/spoilers.js";
  import Thumb from "./Thumb.svelte";

  let {
    song,
    region,
    value = "level"
  }: { song: SongRow; region: Region; value?: "level" | "date" } = $props();
  const text = useText();
  const until = $derived(hiddenUntil(song));
</script>

{#if until !== null}
  <SpoilerRow at={until} />
{:else}
  <ContentRow
    href={`/music/${region}/${song.id}`}
    title={song.title}
    meta={[song.unit ? unitName(text(), song.unit) : null, song.composer]
      .filter(Boolean)
      .join(" · ")}
    value={value === "level"
      ? song.masterLevel !== null
        ? `MASTER ${song.masterLevel}`
        : undefined
      : formatDate(song.publishedAt, text().locale)}
    tick={song.unit ? unitColorByCode[song.unit] : null}
  >
    {#snippet thumb()}
      <Thumb
        src={assets.musicJacket(
          song.assetBundleName,
          musicAssetServer(region, song.availableRegions)
        )}
        class="size-12"
      />
    {/snippet}
  </ContentRow>
{/if}
