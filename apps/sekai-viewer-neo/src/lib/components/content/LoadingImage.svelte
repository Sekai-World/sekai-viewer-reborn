<script lang="ts">
  import type { ClassValue } from "svelte/elements";
  import ImageLoadingRing from "./ImageLoadingRing.svelte";
  import { nearImage } from "./near-image.js";

  let {
    src,
    alt,
    class: className,
    onerror,
    onload,
    showRing = true
  }: {
    src: string;
    alt: string;
    class: ClassValue;
    onerror?: () => void;
    onload?: () => void;
    showRing?: boolean;
  } = $props();

  let img = $state<HTMLImageElement>();
  let status = $derived.by<"loading" | "ready" | "failed">(() => (void src, "loading"));

  function finish(node: Element, success: boolean) {
    if (node !== img || status !== "loading") return;
    status = success ? "ready" : "failed";
    if (success) onload?.();
    else onerror?.();
  }

  // An image with no src also reports complete while waiting for the viewport.
  $effect(() => {
    if (img?.hasAttribute("src") && img.complete) finish(img, img.naturalWidth > 0);
  });
</script>

{#key src}
  <img
    bind:this={img}
    use:nearImage={src}
    {alt}
    class={[className, status !== "ready" && "opacity-0"]}
    onload={(event) => finish(event.currentTarget, true)}
    onerror={(event) => finish(event.currentTarget, false)}
  />
{/key}
{#if showRing && status === "loading"}
  <ImageLoadingRing />
{/if}
