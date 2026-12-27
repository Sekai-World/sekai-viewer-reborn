<script lang="ts">
  import type { Snippet } from "svelte";
  import type { GalleryImage } from "@platform/sekai-domain";
  import LoadingImage from "#lib/components/content/LoadingImage.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openGallery } from "#lib/layers/controller.js";
  import { galleryLabel } from "../gallery/gallery-view.js";

  let {
    title,
    gallery,
    picture,
    trained,
    trainable,
    children
  }: {
    title: string;
    gallery: readonly GalleryImage[];
    picture: string | null;
    trained: boolean;
    trainable: boolean;
    children?: Snippet;
  } = $props();
  const text = useText();
  const full = $derived(gallery.filter((image) => image.kind === "full"));
  const artIndex = $derived(full.findIndex((image) => image.trained === trained));
  const artSources = $derived(full[artIndex]?.sources);
  // A failed frame must never skip the first unframed source in the viewer.
  let frame = $derived(picture);
  let artAttempt = $derived.by(() => (void artSources, 0));
  const src = $derived(frame ?? artSources?.[artAttempt]);
  const openArt = (): void =>
    openGallery({
      title,
      index: artIndex,
      items: full.map((image, index) => ({
        key: image.key,
        label: galleryLabel(text(), image, trainable),
        sources: image.sources.slice(index === artIndex ? artAttempt : 0)
      }))
    });
</script>

{#if src && artIndex >= 0}
  <button
    type="button"
    class="absolute inset-0 size-full cursor-zoom-in focus-visible:-outline-offset-4"
    onclick={openArt}
    aria-label={`${text().t("gallery.title")} · ${galleryLabel(text(), full[artIndex], trainable)}`}
  >
    <LoadingImage
      {src}
      alt={text().t("card.artLabel")}
      class="size-full object-contain"
      onerror={() => {
        if (frame) frame = null;
        else artAttempt += 1;
      }}
    />
  </button>
{:else}
  {@render children?.()}
{/if}
