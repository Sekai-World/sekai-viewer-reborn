<script lang="ts">
  // The short preview of a vocal version: a chamfered play/pause button with its progress.
  import { claimAudio, releaseAudio } from "#lib/audio/exclusive.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";

  let { src }: { src: string | null } = $props();
  const text = useText();

  let audio: HTMLAudioElement | undefined = $state();
  let paused = $state(true);
  let currentTime = $state(0);
  let duration = $state(0);
  let failed = $state(false);
  // From a tap on play until the sound starts (the file loads on first play), and whenever it
  // stalls: the bar along the bottom runs instead of showing the progress.
  let buffering = $state(false);

  // A new version starts from the beginning, stopped.
  $effect(() => {
    void src;
    failed = false;
    buffering = false;
    currentTime = 0;
  });

  // One sound at a time: the preview stops the player, and the player stops it.
  const owner = { stop: () => audio?.pause() };
  $effect(() => () => releaseAudio(owner));

  const toggle = (): void => {
    if (!audio || !src) return;
    if (audio.paused) {
      buffering = true;
      audio.play().catch(() => {
        buffering = false;
        failed = true;
      });
    } else audio.pause();
  };

  const progress = $derived(duration > 0 ? Math.min(1, currentTime / duration) : 0);
</script>

<button
  type="button"
  class="chamfer press relative inline-flex min-h-11 shrink-0 items-center gap-2 overflow-hidden bg-brand px-4 text-sm font-bold text-brand-fg disabled:opacity-45"
  aria-pressed={!paused}
  aria-busy={buffering}
  disabled={!src || failed}
  use:hit
  onclick={toggle}
>
  <span aria-hidden="true" class="w-3 text-center">{paused ? "▶" : "❚❚"}</span>
  {text().t(
    failed ? "song.preview.unavailable" : paused ? "song.preview.play" : "song.preview.pause"
  )}
  {#if buffering}
    <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"></span>
  {:else}
    <span
      class="absolute inset-x-0 bottom-0 h-0.75 origin-left bg-brand-tint"
      style:transform={`scaleX(${progress})`}
      aria-hidden="true"
    ></span>
  {/if}
</button>
{#if src}
  <audio
    bind:this={audio}
    bind:paused
    bind:currentTime
    bind:duration
    {src}
    preload="none"
    onwaiting={() => (buffering = !paused)}
    onplay={() => claimAudio(owner)}
    onplaying={() => (buffering = false)}
    onpause={() => {
      buffering = false;
      releaseAudio(owner);
    }}
    onerror={() => {
      buffering = false;
      failed = true;
    }}
  ></audio>
{/if}
