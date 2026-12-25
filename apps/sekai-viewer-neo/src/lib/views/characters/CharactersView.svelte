<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { buttonClass } from "#lib/components/content/button.js";
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import cakeIcon from "@iconify-icons/mdi/cake-variant";
  import Icon from "#lib/components/Icon.svelte";
  import PinButton from "#lib/components/PinButton.svelte";
  import QueuedImage from "#lib/components/content/QueuedImage.svelte";
  import { textLinkClass } from "#lib/components/content/text-link.js";
  import { assets } from "#lib/data/assets.js";
  import { characterColor, daysUntil, storyPath, unitMembers } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import { derivePalette, scopedPaletteStyle } from "#lib/theme/palette.js";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import CharacterCards from "./CharacterCards.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { characterName, rarityName, unitName } from "#lib/content-labels.js";
  import { formatDate, formatMonthDay, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import type { CharacterPageData, CharacterTab } from "#lib/server/loaders/characters.js";
  import LayerLink from "../LayerLink.svelte";
  import ContentRow from "../library/ContentRow.svelte";
  import EventRowView from "../library/EventRowView.svelte";
  import SongRowView from "../library/SongRowView.svelte";
  import { moreHref, parseLibraryQuery } from "../library/library-query.js";
  import { MoreList } from "../library/more-list.svelte.js";
  import CharacterProfile from "./CharacterProfile.svelte";
  import CharacterTrack from "./CharacterTrack.svelte";

  let { data }: { data: CharacterPageData } = $props();
  const text = useText();

  const id = $derived(data.id);
  const region = $derived(data.region);
  const name = $derived(characterName(text(), id));
  const color = $derived(characterColor(id));
  // The page takes the character's accents (tabs, chips, links) so its colors agree with the banner.
  const accentStyle = $derived(scopedPaletteStyle(derivePalette(color)));
  const unit = $derived(data.unit);

  let failedArt = $state<number | null>(null);
  const collection = $derived.by(() => {
    if (!local.loaded || !data.collectionIds?.length) return null;
    const account = local.account(region);
    return {
      owned: data.collectionIds.filter((cardId) => account.isOwned(cardId)).length,
      total: data.collectionIds.length
    };
  });

  const tabHref = (tab: CharacterTab, extra = ""): string =>
    `/characters?c=${id}${tab === "overview" ? "" : `&tab=${tab}`}${extra}`;
  const setTab = (tab: CharacterTab): void =>
    navigate(tabHref(tab), { replace: true, reset: false });

  const birthdayDays = $derived(data.birthday ? daysUntil(data.birthday, data.now) : null);
  const birthdayLabel = $derived(
    data.birthday
      ? formatMonthDay(
          Date.UTC(2000, data.birthday.month - 1, data.birthday.day),
          text().locale,
          "UTC"
        )
      : null
  );

  const cardQuery = $derived(
    parseLibraryQuery(
      new URLSearchParams({
        cat: "cards",
        c: String(id),
        ...(data.rarity ? { rarity: data.rarity } : {})
      })
    )
  );
  const cards = new MoreList<CardListItem>(
    untrack(() => data.cards),
    () => ""
  );
  $effect.pre(() => {
    const query = cardQuery;
    const href = (page: number): string => moreHref(query, page, region);
    cards.reset(data.cards, href);
  });

  // Every song is loaded at once (the API has no singer filter); they show 48 at a time.
  const SONG_STEP = 48;
  let songsShown = $state(SONG_STEP);
  $effect.pre(() => {
    void data.songs;
    songsShown = SONG_STEP;
  });

  const mates = $derived(unit ? unitMembers[unit].filter((member) => member !== id) : []);
  const ledEvents = $derived(data.events.filter((event) => event.bannerCharacterId === id));
  const recentEvents = $derived(
    data.current
      ? [data.current, ...ledEvents.filter((event) => event.id !== data.current?.id)].slice(0, 2)
      : ledEvents.slice(0, 2)
  );
  const left = $derived(
    data.current?.aggregateAt ? remaining(data.current.aggregateAt, data.now) : null
  );

  const tabs = $derived([
    { value: "overview" as const, label: text().t("characters.tab.overview") },
    { value: "cards" as const, label: text().t("characters.tab.cards") },
    { value: "songs" as const, label: text().t("characters.tab.songs") },
    { value: "story" as const, label: text().t("characters.tab.story") },
    { value: "events" as const, label: text().t("characters.tab.events") },
    { value: "profile" as const, label: text().t("characters.tab.profile") }
  ]);

  // Keep the loaded panel while the tabs and rarity chips reflect the requested URL.
  const pending = $derived(pendingUrl("/characters"));
  const switching = $derived(pending !== null && Number(pending.searchParams.get("c")) !== id);
  const shownTab = $derived.by((): CharacterTab => {
    if (!pending) return data.tab;
    const asked = pending.searchParams.get("tab");
    return tabs.find((tab) => tab.value === asked)?.value ?? "overview";
  });
  const shownRarity = $derived(
    pending && !switching ? pending.searchParams.get("rarity") : data.rarity
  );

  const actionClass = [buttonClass("secondary", "sm"), "whitespace-nowrap"];
</script>

<svelte:head><title>{text().f("page.title", { page: name })}</title></svelte:head>

{#snippet eventList(events: CharacterPageData["events"])}
  <RowList>
    {#each events as event (event.id)}
      {@const live = data.current?.id === event.id}
      <li>
        <EventRowView
          {event}
          {region}
          onAir={live}
          meta={text().t(live ? "characters.events.bonusNow" : "characters.events.led")}
          value={live && left
            ? text().f("content.remaining", { days: left.days, clock: left.clock })
            : formatDate(event.startAt, text().locale)}
        />
      </li>
    {/each}
  </RowList>
{/snippet}

{#snippet songList()}
  <RowList>
    {#each data.songs?.slice(0, songsShown) ?? [] as song (song.id)}
      <li><SongRowView {song} {region} value="date" /></li>
    {/each}
  </RowList>
{/snippet}

{#snippet introduction()}
  <RowList>
    <li>
      <ContentRow
        href={storyPath(region, { kind: "character", id, no: 1 })}
        title={text().f("characters.story.selfTitle", { name })}
        value={`▶ ${text().t("characters.story.read")}`}
      />
    </li>
  </RowList>
{/snippet}

<div
  data-reveal
  class="palette-scope mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-1 pb-8 lg:px-8 lg:pt-3"
  style={accentStyle}
>
  <div class="-mb-2 flex items-center justify-between gap-2">
    <a href="/characters" class={[textLinkClass, "inline-flex min-h-11 items-center gap-1"]}>
      <span aria-hidden="true">‹</span>{text().t("characters.directory")}
    </a>
    {#if !switching}<PinButton destination={`character:${id}`} />{/if}
  </div>

  <div data-results={switching || undefined}>
    <Hero {color} fill>
      <div class="flex flex-wrap items-center gap-3 px-3 py-2 lg:gap-5 lg:px-5">
        <div
          class={[
            "relative flex h-28 shrink-0 items-center justify-center sm:h-36 sm:w-28",
            data.tab === "profile" ? "w-20" : "w-22 overflow-hidden"
          ]}
        >
          {#if data.tab === "profile" || failedArt === id}
            <CharAvatar {id} size={80} alt="" />
          {:else}
            <!-- The trimmed art still has generous transparent margins. Keep the zoom inside its column. -->
            {#key id}
              <QueuedImage
                src={assets.characterTrim(id)}
                alt=""
                class="size-full scale-175 object-contain"
                onerror={() => (failedArt = id)}
              />
            {/key}
          {/if}
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <p class="flex items-center gap-1.5 text-xs font-bold text-muted">
            {#if unit}<UnitIcon {unit} size={16} decorative />{/if}{unitName(text(), unit)}
          </p>
          <h1 class="text-2xl/tight font-black lg:text-3xl">{name}</h1>
          {#if birthdayLabel !== null && birthdayDays !== null}
            <p class="flex items-center gap-1 font-mono text-sm max-[389px]:text-xs">
              <Icon icon={cakeIcon} size={16} class="shrink-0" />
              <span class="sr-only">{text().t("characters.profile.birthday")}</span>
              {text().f("characters.birthday.countdown", {
                date: birthdayLabel,
                days: birthdayDays
              })}
            </p>
          {/if}
        </div>
        <!-- One row on phones: three equal buttons with short names. -->
        <div class="grid w-full grid-cols-3 gap-2 lg:flex lg:w-auto lg:flex-wrap">
          <Chip
            pressed={local.isOshi(id)}
            onclick={() => local.toggleOshi(id)}
            label={text().t(local.isOshi(id) ? "characters.oshi.on" : "characters.oshi.add")}
            class="min-h-10 justify-center"
          >
            {local.isOshi(id) ? "★" : "☆"}
            <span class="lg:hidden">{text().t("characters.oshi.short")}</span>
            <span class="hidden lg:inline"
              >{text().t(local.isOshi(id) ? "characters.oshi.on" : "characters.oshi.add")}</span
            >
          </Chip>
          <LayerLink href={`/model/character-${id}?region=${region}`} class={actionClass}
            >{text().t("characters.model")}</LayerLink
          >
          <a href={`/library?c=${id}`} class={actionClass}
            ><span class="lg:hidden">{text().t("nav.library")}</span><span class="hidden lg:inline"
              >{text().t("characters.openLibrary")}</span
            ></a
          >
        </div>
      </div>
    </Hero>
  </div>

  <div data-results={switching || undefined}>
    <Tabs
      label={text().f("characters.tabsLabel", { name })}
      idPrefix="character-tab"
      {tabs}
      value={shownTab}
      onchange={setTab}
    />
  </div>

  <div data-results={switching || undefined} class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
    <div
      role="tabpanel"
      data-results={data.tab !== "cards" || shownTab !== data.tab || undefined}
      aria-labelledby={`character-tab-${data.tab}`}
      class="flex min-w-0 flex-col gap-3"
    >
      {#if data.tab === "overview"}
        {#if data.activityUnavailable}
          <Empty role="status" class="py-3">{text().t("characters.activityUnavailable")}</Empty>
        {/if}
        {#if data.cards.items.length || collection}
          <Section title={text().t("characters.story.cardMeta")}>
            {#snippet action()}
              {#if collection}
                <a
                  href={tabHref("cards")}
                  class={[textLinkClass, "flex min-h-11 flex-col justify-center gap-1"]}
                >
                  <span>{text().f("characters.collection", collection)} ›</span>
                  <span aria-hidden="true" class="h-1 bg-line">
                    <span
                      class="block h-full bg-hi"
                      style:width="{(100 * collection.owned) / collection.total}%"
                    ></span>
                  </span>
                </a>
              {/if}
            {/snippet}
            <div class="grid grid-cols-4 gap-2 sm:grid-cols-5 sm:gap-3">
              {#each data.cards.items.slice(0, 5) as card, index (card.id)}
                <LayerLink
                  href={`/card/${region}/${card.id}`}
                  class={["min-w-0 hover:text-hi", index === 4 && "max-sm:hidden"]}
                >
                  <CardThumb
                    {card}
                    {region}
                    alt={`${rarityName(text(), card.rarity)} ${card.prefix ?? card.id}`}
                  />
                  {#if isUnreleased(card)}<NotOut />{/if}
                  <span aria-hidden="true" class="mt-1 hidden truncate text-sm font-bold sm:block"
                    >{card.prefix}</span
                  >
                </LayerLink>
              {/each}
            </div>
          </Section>
        {/if}
        {#if recentEvents.length || data.songs?.length}
          <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] gap-3">
            {#if recentEvents.length}
              <Section class="min-w-0" title={text().t("characters.tab.events")}>
                {@render eventList(recentEvents)}
              </Section>
            {/if}
            {#if data.songs?.length}
              <Section class="min-w-0" title={text().t("characters.tab.songs")}>
                {@render songList()}
              </Section>
            {/if}
          </div>
        {/if}
        <Section title={text().t("characters.tab.story")}>
          {@render introduction()}
        </Section>
      {:else if data.tab === "profile"}
        <CharacterProfile
          {id}
          {region}
          {name}
          {unit}
          profile={data.profile}
          character={data.character}
          {birthdayLabel}
        />
      {:else if data.tab === "cards"}
        <div class="flex flex-wrap items-center gap-1.5">
          <Chip
            pressed={shownRarity === null}
            onclick={() => navigate(tabHref("cards"), { replace: true, reset: false })}
            >{text().t("characters.rarityAll")}</Chip
          >
          {#each ["rarity_4", "rarity_3", "rarity_2", "rarity_1", "rarity_birthday"] as rarity (rarity)}
            <Chip
              pressed={shownRarity === rarity}
              onclick={() =>
                navigate(tabHref("cards", shownRarity === rarity ? "" : `&rarity=${rarity}`), {
                  replace: true,
                  reset: false
                })}>{rarityName(text(), rarity)}</Chip
            >
          {/each}
        </div>
        {#key `${id}:${region}:${data.rarity}`}
          <CharacterCards {cards} {region} />
        {/key}
      {:else if data.tab === "songs"}
        {#if data.songs && data.songs.length > 0}
          <p class="font-mono text-xs text-muted">
            {text().f("characters.songsMeta", { count: data.songs.length })}
          </p>
          {@render songList()}
          {#if songsShown < data.songs.length}
            <Button
              variant="secondary"
              size="lg"
              class="self-center"
              onclick={() => (songsShown += SONG_STEP)}
            >
              {text().t("content.loadMore")}
              <span class="ml-1 font-mono text-xs text-muted"
                >{Math.min(songsShown, data.songs.length)} / {data.songs.length}</span
              >
            </Button>
          {/if}
        {:else}
          <Empty>
            {text().t("content.empty")}
          </Empty>
        {/if}
      {:else if data.tab === "story"}
        <Section title={text().t("characters.story.self")}>
          {@render introduction()}
        </Section>
        {#if data.unitChapters.length > 0}
          <Section title={text().t("characters.story.unit")}>
            <RowList>
              {#each data.unitChapters as chapter (chapter.id)}
                <li>
                  <ContentRow
                    href={storyPath(region, {
                      kind: "unit",
                      id: chapter.id,
                      no: chapter.firstEpisode
                    })}
                    title={chapter.title}
                    meta={text().f("characters.story.episodes", { count: chapter.episodes })}
                    value={`▶ ${text().t("characters.story.read")}`}
                  />
                </li>
              {/each}
            </RowList>
          </Section>
        {/if}
        {#if data.cardStories.length > 0}
          <Section
            title={text().t("characters.story.card")}
            meta={text().t("characters.story.cardMeta")}
          >
            <RowList>
              {#each data.cardStories as story (story.cardId)}
                {@const card = data.cards.items.find((item) => item.id === story.cardId)}
                {#if card}
                  <li class="flex min-h-16 items-center gap-3 bg-surf px-4 py-2">
                    <LayerLink href={`/card/${region}/${card.id}`} class="w-12 shrink-0">
                      <CardThumb {card} {region} alt={card.prefix} />
                    </LayerLink>
                    <span class="min-w-0 flex-1 truncate font-bold">{card.prefix}</span>
                    {#if isUnreleased(card)}<NotOut />{/if}
                    {#each story.parts as part (part)}
                      <LayerLink
                        href={`/story/${region}/card/${card.id}-${part}`}
                        class={actionClass}
                        >▶ {text().t(
                          part === 1 ? "characters.story.part1" : "characters.story.part2"
                        )}</LayerLink
                      >
                    {/each}
                  </li>
                {/if}
              {/each}
            </RowList>
          </Section>
        {/if}
        {#if ledEvents.length > 0}
          <Section
            title={text().t("characters.story.event")}
            meta={text().t("characters.story.eventMeta")}
          >
            <RowList>
              {#each ledEvents as event (event.id)}
                <li>
                  <EventRowView
                    {event}
                    {region}
                    href={storyPath(region, { kind: "event", id: event.id, no: 1 })}
                    value={`▶ ${text().t("characters.story.read")}`}
                  />
                </li>
              {/each}
            </RowList>
          </Section>
        {/if}
      {:else if data.tab === "events"}
        {#if data.events.length > 0}
          <p class="font-mono text-xs text-muted">{text().t("characters.events.meta")}</p>
          {@render eventList(data.events)}
        {:else}
          <Empty>
            {text().t("content.empty")}
          </Empty>
        {/if}
      {/if}
    </div>

    <aside
      class={["flex-col gap-5 lg:flex", data.tab === "overview" ? "flex" : "hidden"]}
      aria-label={text().f("characters.asideLabel", { name })}
    >
      {#if data.tab !== "overview" && data.tab !== "events" && data.current && left}
        <LayerLink
          href={`/event/${region}/${data.current.id}`}
          class="flex flex-col gap-1.5 border border-line bg-surf p-3 hover:text-hi"
        >
          <span class="flex items-center gap-2">
            <OnAir label={text().t("content.onAir")} />
            <span class="text-xs text-muted">{text().t("characters.events.bonusNow")}</span>
          </span>
          <span class="font-bold">{data.current.name}</span>
          <span class="font-mono text-xs text-muted"
            >{text().f("content.remaining", { days: left.days, clock: left.clock })}</span
          >
        </LayerLink>
      {/if}
      {#if data.tab !== "overview" || data.cards.items.length || ledEvents.length}
        <Section title={text().f("characters.track", { name })}>
          <CharacterTrack
            cards={data.cards.items}
            events={ledEvents}
            {color}
            now={data.now}
            {region}
            label={text().f("characters.track", { name })}
          />
        </Section>
      {/if}
      {#if mates.length > 0}
        <Section title={text().t("characters.members")}>
          <RowList>
            {#each mates as mate (mate)}
              <li>
                <a
                  href={`/characters?c=${mate}`}
                  class="flex min-h-12 items-center gap-3 bg-surf px-3 py-1.5 hover:text-hi"
                  data-sveltekit-reset="false"
                >
                  <CharacterTag id={mate} size={32} class="gap-x-3 text-sm font-bold" />
                </a>
              </li>
            {/each}
          </RowList>
        </Section>
      {/if}
    </aside>
  </div>
</div>
