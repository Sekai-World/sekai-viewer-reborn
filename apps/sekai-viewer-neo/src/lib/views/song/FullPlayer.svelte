<script lang="ts">
  // The full song in the song layer (DESIGN.md › Player): it plays through the site's player,
  // so it keeps playing after the layer closes. The version is the layer's; choosing another
  // while this song plays switches it at the same point.
  import pauseIcon from "@iconify-icons/mdi/pause";
  import playIcon from "@iconify-icons/mdi/play";
  import playlistCheck from "@iconify-icons/mdi/playlist-check";
  import playlistPlus from "@iconify-icons/mdi/playlist-plus";
  import type { MusicVocal } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { player } from "#lib/audio/player.svelte.js";
  import { trackLine } from "#lib/audio/queue.js";
  import SeekBar from "#lib/audio/SeekBar.svelte";
  import { songTrack } from "#lib/audio/tracks.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { MusicDetailData } from "#lib/server/loaders/musics.js";
  import { vocalName } from "./vocal-label.js";

  let {
    data,
    vocal,
    length
  }: {
    data: MusicDetailData;
    /** The version chosen in the layer. */
    vocal: MusicVocal | null;
    /** The song's length (without the lead-in), when known. */
    length: number | null;
  } = $props();
  const text = useText();

  const track = $derived(
    songTrack(
      {
        region: data.region,
        id: data.music.id,
        title: data.music.title,
        assetBundleName: data.music.assetBundleName,
        assetServer: data.assetServer,
        fillerSec: data.music.fillerSec,
        vocals: data.vocals
      },
      (item, all) => vocalName(text(), item, all),
      vocal?.id
    )
  );
  const current = $derived(player.current?.id === track.id);
  const playing = $derived(current && !player.paused);
  const queued = $derived(player.isQueued(track.id));

  // Another version chosen while this song plays: it goes on in that version. Opening the
  // layer never changes what plays.
  let lastVocal = untrack(() => vocal?.id ?? null);
  $effect(() => {
    const id = vocal?.id ?? null;
    if (id === lastVocal) return;
    lastVocal = id;
    untrack(() => {
      if (id !== null && current) player.setVersion(track.id, String(id));
    });
  });

  const toggle = (): void => {
    if (current) player.toggle();
    else player.playNow(track);
  };
  const seek = (seconds: number): void => {
    if (current) player.seek(seconds);
    else player.playNow(track, seconds);
  };
  const toggleQueue = (): void => {
    const index = player.state.items.findIndex((item) => item.id === track.id);
    if (index >= 0) player.remove(index);
    else player.queue(track);
  };
</script>

{#if track.versions.length > 0}
  <div class="flex flex-col gap-1 border border-line bg-surf px-3 py-2">
    <p class="flex min-w-0 items-baseline gap-2 text-xs">
      <span class="font-bold">{text().t("player.fullSong")}</span>
      {#if current && player.current}
        <span class="min-w-0 truncate text-muted">{trackLine(player.current)}</span>
      {/if}
      {#if current && player.failed}
        <span class="ml-auto shrink-0 text-muted" role="status">{text().t("player.failed")}</span>
      {/if}
    </p>
    <div class="flex items-center gap-2">
      <button
        type="button"
        class="chamfer press relative flex size-11 shrink-0 items-center justify-center overflow-hidden bg-brand text-brand-fg"
        aria-label={text().t(playing ? "player.pause" : "player.playFull")}
        aria-busy={current && player.buffering}
        use:hit
        onclick={toggle}
      >
        <Icon icon={playing ? pauseIcon : playIcon} size={24} />
        {#if current && player.buffering}
          <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"></span>
        {/if}
      </button>
      <SeekBar
        time={current ? player.time : 0}
        total={current && player.duration > 0 ? player.duration : (length ?? 0)}
        onseek={seek}
      />
      <button
        type="button"
        class={[
          "press flex size-11 shrink-0 items-center justify-center disabled:opacity-45",
          queued ? "text-hi" : "hover:text-hi"
        ]}
        aria-label={text().t(queued ? "player.queued" : "player.addToQueue")}
        aria-pressed={queued}
        disabled={current}
        onclick={toggleQueue}
      >
        <Icon icon={queued ? playlistCheck : playlistPlus} size={22} />
      </button>
    </div>
  </div>
{/if}
