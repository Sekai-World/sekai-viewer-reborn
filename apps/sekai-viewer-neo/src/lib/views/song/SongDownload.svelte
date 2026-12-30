<script lang="ts">
  import downloadIcon from "@iconify-icons/mdi/download";
  import { musicDownloadFile, readMusicDownload } from "@platform/music-download";
  import type { Region } from "@platform/sekai-domain";
  import { onDestroy } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Switch from "#lib/components/Switch.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";

  let {
    region,
    id,
    vocalId,
    full,
    hasSilence
  }: { region: Region; id: number; vocalId: number; full: boolean; hasSilence: boolean } = $props();
  const text = useText();
  const formats = ["mp3", "flac", "wav"].map((value) => ({ value, label: value.toUpperCase() }));
  let format = $state("mp3");
  let trim = $state(true);
  let active = $state<AbortController | null>(null);
  let progress = $state(0);
  let failed = $state(false);
  const canTrim = $derived(full && hasSilence && format !== "flac");
  onDestroy(() => active?.abort());

  async function save() {
    if (active) return;
    const file = musicDownloadFile({
      format,
      vocalId: String(vocalId),
      mode: full ? "long" : "short",
      trim: canTrim && trim,
      spoiler: false
    });
    const name = `${region}-${id}-${file}`;
    const controller = new AbortController();
    active = controller;
    failed = false;
    progress = 0;
    try {
      const response = await fetch(`/music/${region}/${id}/download/${file}`, {
        signal: controller.signal
      });
      if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("audio/"))
        throw new Error("Audio unavailable");
      const blob = await readMusicDownload(response, (percent) => {
        progress = Math.floor(percent);
      });
      if (controller.signal.aborted) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      failed = !controller.signal.aborted;
    } finally {
      active = null;
    }
  }
</script>

<details class="border-t border-line">
  <summary class="min-h-11 cursor-pointer content-center text-sm font-bold hover:text-hi"
    >{text().t("song.download")}</summary
  >
  <div class="flex flex-col gap-2">
    {#if active}
      <Button size="lg" busy onclick={() => active?.abort()}
        >{text().t("song.download.cancel")} {progress}%</Button
      >
    {:else}
      <Segmented
        label={text().t("song.download.format")}
        options={formats}
        value={format}
        onchange={(value) => (format = value)}
      />
      {#if canTrim}
        <Switch
          label={text().t("song.download.trim")}
          checked={trim}
          onchange={(checked) => (trim = checked)}
        />
      {/if}
      <Button size="lg" onclick={save}
        ><Icon icon={downloadIcon} size={18} />{text().t("song.download")} · {format.toUpperCase()}</Button
      >
      {#if failed}<p class="text-sm text-muted" role="alert">
          {text().t("song.download.failed")}
        </p>{/if}
    {/if}
  </div>
</details>
