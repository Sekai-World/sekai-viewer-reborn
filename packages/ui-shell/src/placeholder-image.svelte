<script lang="ts">
  import type { HTMLImgAttributes } from "svelte/elements";

  /**
   * An `<img>` that shows the shared loading placeholder (the daisyUI `skeleton`) until
   * it has loaded, then fades in. `placeholder="self"` draws the placeholder on the image
   * box; `"parent"` draws it on the image's parent element, for an image inside its own
   * frame. A failed image drops the placeholder and keeps the caller's `onerror`.
   *
   * Server-rendered images start without the placeholder: after hydration an image that
   * has already loaded (or failed) never shows it, one still on its way does.
   */
  let {
    alt,
    src,
    placeholder = "self",
    class: className,
    onload,
    onerror,
    ...rest
  }: HTMLImgAttributes & {
    alt: string;
    /** Where the placeholder is drawn while the image is pending. */
    placeholder?: "self" | "parent";
  } = $props();

  type LoadStatus = "idle" | "pending" | "loaded" | "complete" | "failed";

  // "loaded" fades in after a wait; "complete" was ready on mount and shows at once.
  let status = $state<LoadStatus>("idle");
  let image: HTMLImageElement | null = $state(null);

  $effect(() => {
    void src;
    if (!image) return;
    if (!image.complete) {
      status = "pending";
    } else {
      status = image.naturalWidth > 0 ? "complete" : "failed";
    }
  });

  $effect(() => {
    const frame = image?.parentElement;
    if (placeholder !== "parent" || status !== "pending" || !frame) return;
    frame.classList.add("skeleton");
    return () => frame.classList.remove("skeleton");
  });
</script>

<img
  bind:this={image}
  {...rest}
  {src}
  {alt}
  class={[className, placeholder === "self" && status === "pending" && "skeleton"]}
  class:placeholder-image-fade-in={status === "loaded"}
  onload={(event) => {
    status = status === "pending" ? "loaded" : "complete";
    onload?.(event);
  }}
  onerror={(event) => {
    status = "failed";
    onerror?.(event);
  }}
/>

<style>
  .placeholder-image-fade-in {
    animation: placeholder-image-fade-in 180ms ease-out;
  }

  @keyframes placeholder-image-fade-in {
    from {
      opacity: 0;
    }
  }

  :global(:root[data-low-motion]) .placeholder-image-fade-in {
    animation: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .placeholder-image-fade-in {
      animation: none;
    }
  }
</style>
