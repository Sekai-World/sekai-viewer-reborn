<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import ImageLoadingRing from "./ImageLoadingRing.svelte";
  import { watchThumbnail } from "./thumbnail-queue.js";

  let {
    src,
    alt,
    class: className,
    onerror,
    overlay
  }: {
    src: string;
    alt: string;
    class: ClassValue;
    onerror?: () => void;
    overlay?: Snippet;
  } = $props();

  let img: HTMLImageElement;
  let status = $state<"loading" | "ready" | "failed">("loading");

  $effect(() => {
    status = "loading";
    return watchThumbnail(
      img,
      src,
      () => (status = "ready"),
      () => {
        status = "failed";
        onerror?.();
      }
    );
  });
</script>

<img
  bind:this={img}
  {alt}
  decoding="async"
  class={[className, status !== "ready" && "opacity-0"]}
/>
{#if status === "loading"}
  <ImageLoadingRing />
{:else if status === "ready"}
  {@render overlay?.()}
{/if}
