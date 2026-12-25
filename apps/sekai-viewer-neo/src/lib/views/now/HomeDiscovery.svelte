<script lang="ts">
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { textLinkClass } from "#lib/components/content/text-link.js";
  import { assets } from "#lib/data/assets.js";
  import { useText } from "#lib/i18n/context.js";
  import type { OshiHomeData } from "./oshi-home.svelte.js";
  import LayerLink from "../LayerLink.svelte";
  import Thumb from "../library/Thumb.svelte";
  import OshiPanel from "./OshiPanel.svelte";

  let {
    sections,
    data,
    eventLive
  }: {
    sections: readonly string[];
    data: OshiHomeData;
    eventLive: boolean;
  } = $props();
  const text = useText();
  const { region, recentCards: cards, recentSongs: songs } = $derived(data);
  const cardsHref = "/library?cat=cards";
  const songsHref = "/library?cat=songs";
</script>

{#snippet catalogue(href: string, label: string)}
  <a
    {href}
    class="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-hi hover:underline"
  >
    {label}<span aria-hidden="true">›</span>
  </a>
{/snippet}

{#snippet introduction(href: string, label: string, description: string)}
  <div>
    <a {href} class={[textLinkClass, "inline-flex min-h-11 items-center gap-1"]}>
      {label}<span aria-hidden="true">›</span>
    </a>
    <p class="text-sm">{description}</p>
  </div>
{/snippet}

<div data-reveal class="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:gap-y-3">
  {#each sections as section (section)}
    {#if section === "oshi"}
      <div class="min-w-0 w-full"><OshiPanel {data} {eventLive} /></div>
    {:else if section === "cards" && cards.length}
      <Section
        title={text().t("now.discover.recentCards")}
        wrap
        class="min-w-0 lg:flex-[5_1_15.5rem]"
      >
        {#snippet action()}{@render catalogue(cardsHref, text().t("unitPage.allCards"))}{/snippet}
        <ul class="grid max-w-148 grid-cols-5 gap-1.5">
          {#each cards as card (card.id)}
            <li>
              <LayerLink
                href={`/card/${region}/${card.id}`}
                title={card.prefix}
                class="press block text-xs font-bold hover:text-hi"
              >
                <CardThumb {card} {region} class="w-full" />
                <span class="mt-1 line-clamp-2 wrap-anywhere">{card.prefix}</span>
              </LayerLink>
            </li>
          {/each}
        </ul>
      </Section>
    {:else if section === "songs" && songs.length}
      <Section
        title={text().t("now.discover.recentSongs")}
        wrap
        class="min-w-0 lg:flex-[3_1_9.5rem]"
      >
        {#snippet action()}{@render catalogue(songsHref, text().t("unitPage.allSongs"))}{/snippet}
        <ul class="grid max-w-88 grid-cols-3 gap-1.5">
          {#each songs as song (song.id)}
            <li>
              <LayerLink
                href={`/music/${region}/${song.id}`}
                title={song.title}
                class="press block text-xs font-bold hover:text-hi"
              >
                <Thumb
                  src={assets.musicJacket(song.assetBundleName, song.assetServer)}
                  class="aspect-square w-full max-sm:max-w-16"
                />
                <span class="mt-1 line-clamp-2 wrap-anywhere">{song.title}</span>
              </LayerLink>
            </li>
          {/each}
        </ul>
      </Section>
    {:else if section === "guide"}
      <details class="w-full border border-line bg-surf px-3">
        <summary class="min-h-11 cursor-pointer py-3 text-sm font-bold marker:text-hi hover:text-hi"
          >{text().t("now.discover.guide")}</summary
        >
        <div class="grid gap-x-6 gap-y-1 border-t border-line pb-3 md:grid-cols-3">
          {@render introduction(
            "/characters",
            text().t("nav.characters"),
            text().t("now.discover.units")
          )}
          {@render introduction(
            cardsHref,
            text().t("library.cat.cards"),
            text().t("now.discover.cards")
          )}
          {@render introduction(
            songsHref,
            text().t("library.cat.songs"),
            text().t("now.discover.songs")
          )}
        </div>
      </details>
    {/if}
  {/each}
</div>
