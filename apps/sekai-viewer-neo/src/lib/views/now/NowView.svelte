<script lang="ts">
  import AdSlot from "#lib/ads/AdSlot.svelte";
  import SupportCard from "../about/SupportCard.svelte";
  import SpecialThanks from "#lib/support/SpecialThanks.svelte";
  import type { Supporter } from "#lib/supporters.js";
  import RowList from "#lib/components/content/RowList.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Now (spec II.1, desktop D1): the event on air (or the latest and the next), quick ways into
  // it, what runs at the same time, your oshi, what's coming, and on desktops
  // the week timeline.
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import { showsSeconds } from "#lib/components/content/countdown.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDateTime, formatMonthDay, formatTime, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import { defaultPrefs } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { NowData } from "#lib/server/loaders/now.js";
  import { characterColor, eventPhase } from "@platform/sekai-domain";
  import { onMount } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import LayerLink from "../LayerLink.svelte";
  import { ownedBonusCards, type IndexCard } from "../event/event-data.js";
  import { loadCardIndex } from "../me/me-api.svelte.js";
  import NowHero from "./NowHero.svelte";
  import HomeDiscovery from "./HomeDiscovery.svelte";
  import FavoriteSongs from "./FavoriteSongs.svelte";
  import RunningCard from "./RunningCard.svelte";
  import WantedAlert from "./WantedAlert.svelte";
  import WeekTimeline from "./WeekTimeline.svelte";
  import { useClock } from "./clock.svelte.js";
  import type { NewsItem } from "#lib/server/loaders/news.js";
  import type { GameVersion } from "#lib/server/loaders/now-extras.js";
  import GameVersions from "./GameVersions.svelte";
  import NowNews from "./NowNews.svelte";
  import { buildUpcoming, type UpcomingKind } from "./upcoming.js";

  let {
    data
  }: {
    data: NowData & {
      thanks: readonly Supporter[];
      news: Promise<readonly NewsItem[] | null>;
      versions: Promise<readonly GameVersion[] | null>;
    };
  } = $props();
  const text = useText();
  const clock = useClock(() => data.now);
  const now = $derived(clock.current);
  const region = $derived(data.region);
  const account = $derived(local.account(region));

  const hero = $derived(data.current ?? data.latest);
  const live = $derived(data.current !== null && eventPhase(data.current, now) === "ongoing");

  const desktop = new MediaQuery("min-width: 64rem", false);
  let mounted = $state(false);
  onMount(() => (mounted = true));
  const layout: readonly string[] = $derived(
    mounted || prefs.loaded
      ? prefs.current.layout[desktop.current ? "desktop" : "mobile"]
      : defaultPrefs.layout.mobile
  );
  const eventEnabled = $derived(mounted && layout.includes("event"));

  // Only consecutive compatible panels share a desktop row. Keep DOM and tab order intact.
  function groupOf(id: string) {
    if (["oshi", "cards", "songs", "guide"].includes(id)) return "discovery";
    if (["favorites", "upcoming", "lastSeen"].includes(id)) return "personal";
    if (id === "news" || id === "versions") return "extras";
    return id;
  }
  const groups = $derived.by(() => {
    const result: { kind: string; sections: string[] }[] = [];
    for (const id of layout) {
      if (id === "cards" && !data.recentCards.length) continue;
      if (id === "songs" && !data.recentSongs.length) continue;
      if (id === "running" && !data.currentGachas.length && !data.nextLive) continue;
      if (id === "favorites" && !local.data.favoriteSongs.length) continue;
      if (id === "lastSeen" && !local.data.lastFind) continue;
      if ((id === "schedule" || id === "lastSeen") && !(mounted && desktop.current)) continue;
      const kind = groupOf(id);
      const previous = result.at(-1);
      if (previous?.kind === kind) previous.sections.push(id);
      else result.push({ kind, sections: [id] });
    }
    return result;
  });

  // "You have N": owned cards of the bonus characters (the owned list is local).
  let index = $state<IndexCard[] | null>(null);
  $effect(() => {
    if (!eventEnabled || !live || account.data.owned.length === 0) return;
    let active = true;
    loadCardIndex(region).then(
      (cards) => {
        if (active) index = cards;
      },
      () => {}
    );
    return () => {
      active = false;
      index = null;
    };
  });
  const bonusOwned = $derived(
    index === null
      ? null
      : ownedBonusCards(index, account.data.owned, data.bonus, [], true, account.data.cardDetails)
          .length
  );

  const tiles = $derived(
    hero && live
      ? [
          { tab: "rank", label: text().t("now.tile.rank"), sub: text().t("now.tile.rankSub") },
          {
            tab: "bonus",
            label: text().t("now.tile.bonus"),
            sub:
              bonusOwned === null
                ? text().f("now.tile.bonusCharacters", { count: data.bonus.characters.length })
                : text().f("now.tile.bonusOwned", { count: bonusOwned })
          },
          { tab: "pick", label: text().t("now.tile.pick"), sub: text().t("now.tile.pickSub") },
          { tab: "story", label: text().t("now.tile.story"), sub: text().t("now.tile.storySub") }
        ]
      : []
  );

  const upcoming = $derived(buildUpcoming(data, now));
  const kindLabels: Record<UpcomingKind, string> = $derived({
    eventStart: text().t("now.upcoming.kind.eventStart"),
    gachaStart: text().t("now.upcoming.kind.gachaStart"),
    live: text().t("now.upcoming.kind.live"),
    cards: text().t("now.upcoming.kind.cards"),
    song: text().t("now.upcoming.kind.song"),
    birthday: text().t("now.upcoming.kind.birthday")
  });
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("shared.shell.home") })}</title></svelte:head
>

{#snippet eventPanel()}
  {#if hero}
    <div data-reveal class="flex flex-col gap-2">
      <NowHero event={hero} {region} {now} />
      {#if tiles.length > 0}
        <nav
          class="grid grid-cols-4 gap-px border border-line bg-line"
          aria-label={text().t("now.tile.label")}
        >
          {#each tiles as tile (tile.tab)}
            <LayerLink
              href={`/event/${region}/${hero.id}?tab=${tile.tab}`}
              class="flex min-h-16 flex-col justify-center gap-0.5 bg-surf p-2 hover:text-hi lg:px-3"
            >
              <span class="text-sm font-black">{tile.label}</span>
              <span class="truncate text-[11px] text-muted">{tile.sub}</span>
            </LayerLink>
          {/each}
        </nav>
      {/if}
      {#if !data.current && data.next}
        <LayerLink
          href={`/event/${region}/${data.next.id}`}
          class="flex min-h-14 items-center gap-3 border border-line bg-surf px-3 py-2 hover:text-hi"
        >
          <span class="w-20 shrink-0 text-xs text-muted">{text().t("now.next")}</span>
          <span class="min-w-0 flex-1 truncate font-bold">{data.next.name}</span>
          <span class="shrink-0 font-mono text-xs text-muted"
            >{formatDateTime(data.next.startAt, text().locale)}</span
          >
        </LayerLink>
      {/if}
    </div>
  {:else}
    <Empty dashed data-reveal>
      {text().t("now.noEvent")}
    </Empty>
  {/if}
{/snippet}

{#snippet running()}
  {#snippet swipeHint()}
    <span class="text-xs text-muted lg:hidden" aria-hidden="true">{text().t("now.same.swipe")}</span
    >
  {/snippet}
  <Section data-reveal title={text().t("now.same.title")} action={swipeHint}>
    <!-- Pause the row as one so horizontal scrolling cannot shift individual beats. -->
    <ul
      use:pauseOffscreen
      class="no-scrollbar -mx-4 -mb-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-4 lg:mx-0 lg:mb-0 lg:pb-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:scroll-px-0 lg:px-0"
    >
      {#each data.currentGachas as gacha (gacha.id)}
        {@const left = remaining(gacha.endAt, now)}
        <li class="contents">
          <RunningCard
            href={`/gacha/${region}/${gacha.id}`}
            name={gacha.name}
            meta={text().f("now.same.gacha", { days: left.days, clock: left.clock })}
            src={assets.gachaBanner(gacha.id, region)}
            fallback={assets.gachaLogo(gacha.assetBundleName, region)}
            ending={showsSeconds(gacha.endAt - now)}
            progress={(now - gacha.startAt) / (gacha.endAt - gacha.startAt)}
          />
        </li>
      {/each}
      {#if data.nextLive}
        <li class="contents">
          <RunningCard
            href={`/live/${region}/${data.nextLive.id}`}
            name={data.nextLive.name}
            meta={text().f("now.same.live", {
              time: formatDateTime(data.nextLive.showAt, text().locale)
            })}
            src={assets.virtualLiveBanner(data.nextLive.assetBundleName, region)}
          />
        </li>
      {/if}
    </ul>
  </Section>
  <AdSlot place="now" />
{/snippet}

{#snippet upcomingPanel()}
  <Section data-reveal title={text().t("now.upcoming.title")}>
    {#if upcoming.length === 0}
      <p class="text-sm text-muted">{text().t("now.upcoming.none")}</p>
    {:else}
      <RowList>
        {#each upcoming as item (item.key)}
          <li>
            {#snippet body()}
              <span class="flex w-12 shrink-0 flex-col font-mono text-xs text-muted">
                <span>{formatMonthDay(item.at, text().locale)}</span>
                {#if item.kind !== "birthday"}<span class="text-[11px]"
                    >{formatTime(item.at, text().locale)}</span
                  >{/if}
              </span>
              <span
                class={["w-1.5 shrink-0 self-stretch", item.kind === "birthday" ? "" : "bg-hi"]}
                style:background={item.kind === "birthday"
                  ? characterColor(item.characterIds?.[0])
                  : undefined}
                aria-hidden="true"
              ></span>
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="text-[11px] text-muted">{kindLabels[item.kind]}</span>
                {#if item.kind === "birthday"}
                  <CharacterList ids={item.characterIds ?? []} size={20} class="pt-0.5" />
                {:else if item.kind !== "cards"}
                  {@const names = [item.name ?? "", ...item.others]}
                  <span class="flex min-w-0 items-baseline gap-1.5" title={names.join(", ")}>
                    <span class="truncate text-sm font-bold">{names.join(", ")}</span>
                    {#if item.count > 1}<span class="shrink-0 font-mono text-xs text-muted"
                        >{text().f("now.upcoming.more", { count: item.count - 1 })}</span
                      >{/if}
                  </span>
                {:else}
                  <span class="flex flex-wrap gap-1 pt-0.5">
                    {#each item.cards ?? [] as card (card.id)}
                      <LayerLink href={`/card/${region}/${card.id}`} class="press block">
                        <CardThumb {card} {region} class="w-10" alt={card.prefix} />
                      </LayerLink>
                    {/each}
                  </span>
                {/if}
              </span>
            {/snippet}
            {#if item.href}
              <LayerLink
                href={item.href}
                class="flex min-h-11 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
              >
                {@render body()}
                <span aria-hidden="true">›</span>
              </LayerLink>
            {:else}
              <div class="flex min-h-11 items-center gap-3 bg-surf px-3 py-2">
                {@render body()}
              </div>
            {/if}
          </li>
        {/each}
      </RowList>
    {/if}
  </Section>
{/snippet}

<div class="flex flex-col gap-6 px-4 pt-4 pb-8 lg:px-8 lg:pt-8">
  <SpecialThanks place="now" people={data.thanks} />
  <SupportCard variant="band" />
  {#if account.data.wanted.length > 0}
    <WantedAlert {region} {now} />
  {/if}
  {#each groups as group (group.sections[0])}
    {#if group.kind === "event"}
      {@render eventPanel()}
    {:else if group.kind === "discovery"}
      <HomeDiscovery sections={group.sections} data={{ ...data, now }} eventLive={live} />
    {:else if group.kind === "schedule"}
      <WeekTimeline {data} {now} />
    {:else if group.kind === "running"}
      {@render running()}
    {:else}
      <div
        class={[
          "grid grid-cols-1 items-start gap-6",
          group.sections.length > 1 &&
            (group.kind === "personal"
              ? "lg:grid-cols-2"
              : group.sections[0] === "news"
                ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
                : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")
        ]}
      >
        {#each group.sections as id (id)}
          {#if id === "favorites"}
            <div data-reveal><FavoriteSongs {region} /></div>
          {:else if id === "upcoming"}
            {@render upcomingPanel()}
          {:else if id === "lastSeen" && local.data.lastFind}
            {@const find = local.data.lastFind}
            <Section data-reveal title={text().t("now.lastSeen.title")}>
              <a
                href={`/library?${find.query}`}
                class="flex min-h-14 flex-col justify-center border border-line bg-surf px-3 py-2 hover:text-hi"
              >
                <span class="truncate font-bold">{find.label}</span>
              </a>
            </Section>
          {:else if id === "news"}
            <div data-reveal><NowNews news={data.news} /></div>
          {:else if id === "versions"}
            <div data-reveal><GameVersions versions={data.versions} {region} /></div>
          {/if}
        {/each}
      </div>
    {/if}
  {/each}
  <button
    type="button"
    class="min-h-11 self-end px-2 text-xs font-bold text-muted hover:text-hi"
    onclick={() => openLayer("personalize")}>{text().t("layout.editHome")}</button
  >
</div>
