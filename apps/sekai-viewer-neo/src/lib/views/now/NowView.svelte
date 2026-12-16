<script lang="ts">
  // Now (spec II.1, desktop D1): the event on air (or the latest and the next), quick ways into
  // it, what runs at the same time, your oshi, what's coming, and on desktops the week timeline.
  import { characterName } from "#lib/content-labels.js";
  import { formatDateTime, formatMonthDay, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { eventHiddenUntil } from "#lib/spoilers.js";
  import type { NowData } from "#lib/server/loaders/now.js";
  import { eventPhase } from "@platform/sekai-domain";
  import { onMount } from "svelte";
  import LayerLink from "../LayerLink.svelte";
  import { ownedBonusCards, type IndexCard } from "../event/event-data.js";
  import { loadCardIndex } from "../me/me-api.svelte.js";
  import NowHero from "./NowHero.svelte";
  import OshiPanel from "./OshiPanel.svelte";
  import WeekTimeline from "./WeekTimeline.svelte";
  import { useClock } from "./clock.svelte.js";

  let { data }: { data: NowData } = $props();
  const text = useText();
  const clock = useClock(() => data.now);
  const now = $derived(clock.current);
  const region = $derived(data.region);

  const hero = $derived(data.current ?? data.latest);
  const live = $derived(data.current !== null && eventPhase(data.current, now) === "ongoing");
  // Settings › Spoilers: an event not started yet shows only its date.
  const nextHidden = $derived(data.next !== null && eventHiddenUntil(data.next, now) !== null);

  // "You have N": owned cards of the bonus characters (the owned list is local).
  let index = $state<IndexCard[] | null>(null);
  $effect(() => {
    if (!live || local.data.owned.length === 0) return;
    let active = true;
    loadCardIndex(region).then(
      (cards) => {
        if (active) index = cards;
      },
      () => {}
    );
    return () => {
      active = false;
    };
  });
  const bonusOwned = $derived(
    index === null ? null : ownedBonusCards(index, local.data.owned, data.bonus, [], true).length
  );

  let mounted = $state(false);
  onMount(() => (mounted = true));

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

  type Upcoming = { key: string; at: number; label: string; href: string | null };
  const upcoming: Upcoming[] = $derived(
    [
      ...(data.next && data.next.startAt !== null
        ? [
            {
              key: `e${data.next.id}`,
              at: data.next.startAt,
              label: nextHidden
                ? text().t("spoilers.placeholder")
                : text().f("now.upcoming.event", { name: data.next.name }),
              href: nextHidden ? null : `/event/${region}/${data.next.id}`
            }
          ]
        : []),
      ...data.upcomingBirthdays.map((birthday) => ({
        key: `b${birthday.characterId}`,
        at: birthday.at,
        label: text().f("now.upcoming.birthday", {
          name: characterName(text(), birthday.characterId)
        }),
        href: null
      }))
    ]
      .sort((left, right) => left.at - right.at)
      .slice(0, 6)
  );

  const cardClass =
    "flex w-64 shrink-0 snap-start flex-col gap-1 border border-line bg-surf p-3 hover:text-hi lg:w-auto";
</script>

<svelte:head><title>{text().f("page.title", { page: text().t("nav.now") })}</title></svelte:head>

<div class="flex flex-col gap-6 px-4 pt-4 pb-8 lg:px-8 lg:pt-8">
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
      {#if !data.current && data.next && nextHidden}
        <div
          class="flex min-h-14 items-center gap-3 border border-line bg-surf px-3 py-2 text-muted"
        >
          <span class="w-20 shrink-0 text-xs">{text().t("now.next")}</span>
          <span class="min-w-0 flex-1 truncate font-bold">{text().t("spoilers.placeholder")}</span>
          <span class="shrink-0 font-mono text-xs"
            >{formatDateTime(data.next.startAt, text().locale)}</span
          >
        </div>
      {:else if !data.current && data.next}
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
    <p data-reveal class="lanes border border-dashed border-line2 p-5 text-sm text-muted">
      {text().t("now.noEvent")}
    </p>
  {/if}

  {#if mounted}
    <div class="hidden lg:block"><WeekTimeline {data} {now} /></div>
  {/if}

  {#if data.currentGachas.length > 0 || data.nextLive || data.newestSong}
    <section data-reveal class="flex flex-col gap-2" aria-labelledby="now-same-time">
      <div class="flex items-baseline gap-2">
        <h3 id="now-same-time" class="tick-heading flex-1 text-[15px] font-black">
          {text().t("now.same.title")}
        </h3>
        <span class="text-xs text-muted lg:hidden" aria-hidden="true"
          >{text().t("now.same.swipe")}</span
        >
      </div>
      <ul
        class="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0"
      >
        {#each data.currentGachas as gacha (gacha.id)}
          {@const left = remaining(gacha.endAt, now)}
          <li class="contents">
            <LayerLink href={`/gacha/${region}/${gacha.id}`} class={cardClass}>
              <span class="text-xs text-muted"
                >{text().f("now.same.gacha", { days: left.days, clock: left.clock })}</span
              >
              <span class="line-clamp-2 font-bold">{gacha.name}</span>
              <span class="mt-auto text-xs text-muted">{text().t("now.same.gachaHint")}</span>
            </LayerLink>
          </li>
        {/each}
        {#if data.nextLive}
          <li class="contents">
            <LayerLink href={`/live/${region}/${data.nextLive.id}`} class={cardClass}>
              <span class="text-xs text-muted"
                >{text().f("now.same.live", {
                  time: formatDateTime(data.nextLive.showAt, text().locale)
                })}</span
              >
              <span class="line-clamp-2 font-bold">{data.nextLive.name}</span>
              <span class="mt-auto text-xs text-muted">{text().t("now.same.liveHint")}</span>
            </LayerLink>
          </li>
        {/if}
        {#if data.newestSong}
          <li class="contents">
            <LayerLink href={`/music/${region}/${data.newestSong.id}`} class={cardClass}>
              <span class="text-xs text-muted"
                >{text().f("now.same.song", {
                  date: formatMonthDay(data.newestSong.publishedAt, text().locale)
                })}</span
              >
              <span class="line-clamp-2 font-bold">{data.newestSong.title}</span>
              <span class="mt-auto text-xs text-muted">{text().t("now.same.songHint")}</span>
            </LayerLink>
          </li>
        {/if}
      </ul>
    </section>
  {/if}

  <div class="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
    <div data-reveal><OshiPanel {data} eventLive={live} /></div>

    <section data-reveal class="flex flex-col gap-2" aria-labelledby="now-upcoming">
      <h3 id="now-upcoming" class="tick-heading text-[15px] font-black">
        {text().t("now.upcoming.title")}
      </h3>
      {#if upcoming.length === 0}
        <p class="text-sm text-muted">{text().t("now.upcoming.none")}</p>
      {:else}
        <ul class="flex flex-col gap-px border border-line bg-line">
          {#each upcoming as item (item.key)}
            <li>
              {#if item.href}
                <LayerLink
                  href={item.href}
                  class="flex min-h-11 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
                >
                  <span class="w-14 shrink-0 font-mono text-xs text-muted"
                    >{formatMonthDay(item.at, text().locale)}</span
                  >
                  <span class="min-w-0 flex-1 truncate text-sm font-bold">{item.label}</span>
                  <span aria-hidden="true">›</span>
                </LayerLink>
              {:else}
                <div class="flex min-h-11 items-center gap-3 bg-surf px-3 py-2">
                  <span class="w-14 shrink-0 font-mono text-xs text-muted"
                    >{formatMonthDay(item.at, text().locale)}</span
                  >
                  <span class="min-w-0 flex-1 truncate text-sm">{item.label}</span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    {#if local.data.lastFind}
      {@const find = local.data.lastFind}
      <section data-reveal class="hidden flex-col gap-2 lg:flex" aria-labelledby="now-last-seen">
        <h3 id="now-last-seen" class="tick-heading text-[15px] font-black">
          {text().t("now.lastSeen.title")}
        </h3>
        <a
          href={`/find?${find.query}`}
          class="flex min-h-14 flex-col justify-center border border-line bg-surf px-3 py-2 hover:text-hi"
        >
          <span class="truncate font-bold">{find.label}</span>
          <span class="text-xs text-muted">{text().t("now.lastSeen.hint")}</span>
        </a>
      </section>
    {/if}
  </div>
</div>
