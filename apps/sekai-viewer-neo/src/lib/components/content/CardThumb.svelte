<script lang="ts">
  // A card's square thumbnail as the game draws it: the art, the rarity frame, the attribute
  // icon and the stars (DESIGN.md › Game content: always framed).
  import rarityBirthdayUrl from "@platform/image-composer/assets/card-icons/rarity_birthday.png";
  import starTrainedUrl from "@platform/image-composer/assets/card-icons/rarity_star_afterTraining.png";
  import starNormalUrl from "@platform/image-composer/assets/card-icons/rarity_star_normal.png";
  import frame1Url from "@platform/image-composer/assets/card-frames/cardFrame_S_1.png";
  import frame2Url from "@platform/image-composer/assets/card-frames/cardFrame_S_2.png";
  import frame3Url from "@platform/image-composer/assets/card-frames/cardFrame_S_3.png";
  import frame4Url from "@platform/image-composer/assets/card-frames/cardFrame_S_4.png";
  import frameBirthdayUrl from "@platform/image-composer/assets/card-frames/cardFrame_S_bd.png";
  import { canTrain, rarityStars, trainedOnly, type Region } from "@platform/sekai-domain";
  import { attrIcon } from "#lib/content-labels.js";
  import { composedThumbnailUrl } from "#lib/composed-image.js";
  import { assets } from "#lib/data/assets.js";

  export type ThumbCard = {
    readonly assetBundleName: string | null;
    readonly attr: string | null;
    readonly rarity: string | null;
    /** Comes already trained: only the trained art exists (`trainedOnly`). */
    readonly initialTrained?: boolean;
  };

  let {
    card,
    trained = false,
    region = "jp",
    alt = "",
    ring = false,
    dim = false,
    class: className = ""
  }: {
    card: ThumbCard;
    /** Shows the trained art (3★ and 4★ only; always for a card that comes trained). */
    trained?: boolean;
    region?: Region;
    alt?: string;
    /** The teal ring of an oshi's card. */
    ring?: boolean;
    /** Not owned: drawn faded. */
    dim?: boolean;
    class?: string;
  } = $props();

  const frames: Record<string, string> = {
    rarity_1: frame1Url,
    rarity_2: frame2Url,
    rarity_3: frame3Url,
    rarity_4: frame4Url,
    rarity_birthday: frameBirthdayUrl
  };

  const showTrained = $derived((trained && canTrain(card.rarity)) || trainedOnly(card));
  const stars = $derived(rarityStars(card.rarity));
  const star = $derived(
    card.rarity === "rarity_birthday"
      ? rarityBirthdayUrl
      : showTrained
        ? starTrainedUrl
        : starNormalUrl
  );
  // Thumbnails live in the JP bucket (the other buckets lack most of them); a card released
  // only outside Japan has its thumbnail in its own region's bucket, tried next.
  const sources = $derived(
    [...new Set(["jp", region] as const)]
      .map((server) => assets.cardThumbnail(card.assetBundleName, showTrained, server))
      .filter((url) => url !== null)
  );
  let attempt = $state(0);
  $effect(() => {
    void sources;
    attempt = 0;
  });
  const src = $derived(sources[attempt] ?? null);
  const failed = $derived(attempt >= sources.length);

  // One picture composed on the server (`/img`) draws the art with the frame and icons; when it
  // fails, the art is drawn under the layered frame and icons below.
  const composed = $derived(composedThumbnailUrl(card, region, showTrained));
  let composedFailed = $state(false);
  $effect(() => {
    void composed;
    composedFailed = false;
  });
</script>

<div
  class={[
    "relative aspect-square overflow-hidden bg-line",
    ring && "outline-2 outline-offset-1 outline-hi",
    dim && "opacity-45",
    className
  ]}
>
  {#if composed && !composedFailed}
    <img
      src={composed}
      {alt}
      loading="lazy"
      decoding="async"
      class="absolute inset-0 size-full"
      onerror={() => (composedFailed = true)}
    />
  {:else}
    {#if src && !failed}
      <img
        {src}
        {alt}
        loading="lazy"
        decoding="async"
        class="absolute inset-[4%] size-[92%] object-cover"
        onerror={() => (attempt += 1)}
      />
    {/if}
    <svg class="absolute inset-0 size-full" viewBox="0 0 100 100" aria-hidden="true">
      {#if frames[card.rarity ?? ""]}
        <image href={frames[card.rarity ?? ""]} width="100" height="100" />
      {/if}
      {#if attrIcon(card.attr)}
        <image href={attrIcon(card.attr)} x="0" y="0" width="29" height="29" />
      {/if}
      {#each Array.from({ length: stars }, (_, index) => index) as index (index)}
        <image href={star} x={2 + index * 21} y="73" width="22" height="22" />
      {/each}
    </svg>
  {/if}
</div>
