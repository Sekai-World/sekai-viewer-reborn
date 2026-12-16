<script lang="ts">
  import { hiddenUntil } from "#lib/spoilers.js";
  import SpoilerTile from "../library/SpoilerTile.svelte";
  // A card (DESIGN.md › Layers; spec III.1): its art, stats, skill, stories and what it relates to.
  import {
    canTrain,
    trainedOnly,
    characterColor,
    formatSkillDescription,
    unitOfCharacter
  } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import StatTile from "#lib/components/content/StatTile.svelte";
  import { attrName, characterName, rarityName, skillName, unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CardDetailData } from "#lib/server/loaders/cards.js";
  import LayerLink from "../LayerLink.svelte";
  import { useView, withParam } from "../view-context.js";

  let { data }: { data: CardDetailData } = $props();
  const text = useText();
  const view = useView();

  const card = $derived(data.card);
  const region = $derived(data.region);
  // A card that comes trained has only its trained art: no choice to offer.
  const onlyTrained = $derived(trainedOnly(card));
  const trainable = $derived(canTrain(card.rarity) && !onlyTrained);
  const trained = $derived(
    onlyTrained || (trainable && view.url().searchParams.get("art") === "trained")
  );
  const unit = $derived(card.character?.unit ?? unitOfCharacter(card.characterId ?? 0));
  const name = $derived(characterName(text(), card.characterId));
  const color = $derived(characterColor(card.characterId));
  const skillLevel = $derived(card.skill?.maxLevel ?? 4);
  const description = $derived(
    card.skill ? formatSkillDescription({ skill: card.skill, skillLevel }) : null
  );
  // JP first, then the card's region: a card released only outside Japan has its art there.
  const artSources = $derived(
    [...new Set(["jp", region] as const)]
      .map((server) => assets.cardFull(card.assetBundleName, trained, server))
      .filter((url) => url !== null)
  );
  let artAttempt = $state(0);
  $effect(() => {
    void artSources;
    artAttempt = 0;
  });
  const art = $derived(artSources[artAttempt] ?? null);
  const artFailed = $derived(artAttempt >= artSources.length);

  $effect(() => {
    local.viewed({
      kind: "card",
      href: `/card/${region}/${card.id}`,
      title: card.prefix
    });
  });

  const storyKinds = ["first_part", "second_part"] as const;
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: card.prefix })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero {color} class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <div class="relative aspect-video w-full">
      {#if art && !artFailed}
        <img
          src={art}
          alt={text().t("card.artLabel")}
          class="absolute inset-0 size-full object-cover"
          onerror={() => (artAttempt += 1)}
        />
      {:else}
        <div class="absolute inset-0 flex items-center justify-center">
          <CardThumb {card} {trained} {region} class="w-28" />
        </div>
      {/if}
    </div>
  </Hero>

  <header class="flex items-start gap-3">
    <CardThumb
      {card}
      {trained}
      {region}
      class="w-16 shrink-0"
      ring={local.isOshi(card.characterId ?? 0)}
    />
    <div class="flex min-w-0 flex-col gap-0.5">
      <p class="truncate text-xs text-muted">
        {name} · {unitName(text(), unit)} · {attrName(text(), card.attr)} · {rarityName(
          text(),
          card.rarity
        )}
      </p>
      <h2 class="text-xl/tight font-black">{card.prefix}</h2>
    </div>
  </header>

  {#if trainable}
    <Segmented
      label={text().t("card.artLabel")}
      options={[
        { value: "untrained", label: text().t("card.untrained") },
        { value: "trained", label: text().t("card.trained") }
      ]}
      value={trained ? "trained" : "untrained"}
      onchange={(value) =>
        view.setUrl(withParam(view.url(), "art", value === "trained" ? "trained" : null))}
    />
  {/if}

  <!-- Power and debut are as wide as their figures; the skill takes the rest and wraps. -->
  <div class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2">
    <StatTile label={text().t("card.power")} value={formatNumber(data.max?.total, text().locale)} />
    <StatTile
      label={text().t("card.skill")}
      value={skillName(text(), card.skill?.kind)}
      mono={false}
    />
    <StatTile label={text().t("card.debut")} value={formatDate(card.releaseAt, text().locale)} />
  </div>

  {#if data.max}
    <Section
      title={text().t("card.stats")}
      meta={text().f("card.powerHint", { level: data.max.level })}
    >
      <dl class="grid grid-cols-3 gap-px border border-line bg-line">
        {#each [["card.performance", data.max.performance], ["card.technique", data.max.technique], ["card.stamina", data.max.stamina]] as const as [key, value] (key)}
          <div class="flex flex-col bg-surf px-3 py-2">
            <dt class="text-xs text-muted">{text().t(key)}</dt>
            <dd class="font-mono font-bold">{formatNumber(value, text().locale)}</dd>
          </div>
        {/each}
      </dl>
    </Section>
  {/if}

  {#if card.skill}
    <Section
      title={card.skill.name ?? text().t("card.skill")}
      meta={text().f("card.skillAt", { level: skillLevel })}
    >
      <p class="text-sm whitespace-pre-line">{description ?? "—"}</p>
    </Section>
  {/if}

  <Section title={text().t("card.watch")}>
    <div class="flex flex-wrap gap-2">
      {#each storyKinds as part (part)}
        {@const episode = data.episodes.find((item) => item.part === part)}
        {#if episode}
          <LayerLink
            href={`/story/${region}/card/${episode.id}`}
            class="chamfer press inline-flex min-h-10 items-center gap-1.5 bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
            >▶ {text().t(`card.story.${part}`)}</LayerLink
          >
        {/if}
      {/each}
      <LayerLink
        href={`/model/card-${card.id}?region=${region}${trained ? "&art=trained" : ""}`}
        class="chamfer press inline-flex min-h-10 items-center gap-1.5 bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
        >{text().t("card.model")}</LayerLink
      >
    </div>
  </Section>

  {#if data.events.length > 0 || data.gachas.length > 0}
    <Section title={text().t("card.related")}>
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each data.events as event (event.id)}
          <li>
            <LayerLink
              href={`/event/${region}/${event.id}`}
              class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
            >
              <span class="w-20 shrink-0 text-xs text-muted">{text().t("card.fromEvent")}</span>
              <span class="min-w-0 flex-1 truncate font-bold">{event.name}</span>
              <span aria-hidden="true">›</span>
            </LayerLink>
          </li>
        {/each}
        {#each data.gachas as gacha (gacha.id)}
          <li>
            <LayerLink
              href={`/gacha/${region}/${gacha.id}`}
              class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
            >
              <span class="w-20 shrink-0 text-xs text-muted">{text().t("card.recruitedIn")}</span>
              <span class="min-w-0 flex-1 truncate font-bold">{gacha.name}</span>
              <span aria-hidden="true">›</span>
            </LayerLink>
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if data.siblings.length > 0}
    <Section title={text().f("card.siblings", { name, rarity: rarityName(text(), card.rarity) })}>
      <ul class="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {#each data.siblings as sibling (sibling.id)}
          {@const until = hiddenUntil(sibling)}
          <li>
            {#if until !== null}
              <SpoilerTile at={until} />
            {:else}
              <LayerLink
                href={`/card/${region}/${sibling.id}`}
                class="block"
                title={sibling.prefix}
              >
                <CardThumb card={sibling} {region} alt={sibling.prefix} />
              </LayerLink>
            {/if}
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if card.flavorText && card.flavorText !== "-"}
    <Section title={text().t("card.flavor")}>
      <p class="text-sm whitespace-pre-line text-soft">{card.flavorText}</p>
    </Section>
  {/if}

  <div class="flex flex-wrap gap-2">
    <Chip pressed={local.isOwned(card.id)} onclick={() => local.toggleOwned(card.id)}>
      {text().t(local.isOwned(card.id) ? "card.owned.added" : "card.owned.add")}
    </Chip>
    <Chip pressed={local.inCompare(card.id)} onclick={() => local.toggleCompare(card.id)}>
      {text().t(local.inCompare(card.id) ? "card.compare.added" : "card.compare.add")}
    </Chip>
    <Chip pressed={local.isFavoriteCard(card.id)} onclick={() => local.toggleFavoriteCard(card.id)}>
      {text().t(local.isFavoriteCard(card.id) ? "card.favorite.added" : "card.favorite.add")}
    </Chip>
    {#if card.characterId}
      <a
        href={`/characters?c=${card.characterId}`}
        class="inline-flex min-h-9 items-center px-2 text-sm font-bold text-hi hover:underline"
        >{text().f("card.openCharacter", { name })}</a
      >
    {/if}
  </div>
</article>
