<script lang="ts">
  // Now › Your oshi (spec II.1): the first oshi's newest card, whether they give this event's
  // bonus, and their birthday countdown. The oshi is local, so the card loads in the browser.
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { attrName, characterName, rarityName } from "#lib/content-labels.js";
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import type { NowData } from "#lib/server/loaders/now.js";
  import LayerLink from "../LayerLink.svelte";

  let { data, eventLive }: { data: NowData; eventLive: boolean } = $props();
  const text = useText();

  const oshi = $derived(local.data.oshi[0] ?? null);
  const name = $derived(oshi === null ? "" : characterName(text(), oshi));
  const birthday = $derived(data.birthdays.find((item) => item.characterId === oshi) ?? null);
  const isBonus = $derived(oshi !== null && data.bonus.characters.includes(oshi));

  let card = $state<CardListItem | null>(null);
  let loading = $state(false);
  $effect(() => {
    const id = oshi;
    card = null;
    if (id === null) return;
    let live = true;
    loading = true;
    fetch(`/api/now/${data.region}/latest-card?character=${id}`)
      .then((response) => (response.ok ? (response.json() as Promise<CardListItem | null>) : null))
      .then(
        (loaded) => {
          if (live) card = loaded;
        },
        () => {}
      )
      .finally(() => {
        if (live) loading = false;
      });
    return () => {
      live = false;
    };
  });
</script>

{#if !local.loaded}
  <div class="h-32 animate-pulse bg-line" aria-hidden="true"></div>
{:else if oshi === null}
  <Section title={text().t("now.oshi.title")}>
    <button
      type="button"
      class="lanes press flex min-h-14 w-full items-center gap-3 border border-dashed border-line2 px-4 py-3 text-left text-sm font-bold text-hi"
      use:hit
      onclick={() => openLayer("oshi")}
    >
      <span
        class="flex size-8 items-center justify-center rounded-full border-2 border-dashed border-line2"
        aria-hidden="true">+</span
      >
      {text().t("now.oshi.pick")}
    </button>
  </Section>
{:else}
  <Section title={text().f("now.oshi.titleNamed", { name })}>
    <ul class="flex flex-col gap-px border border-line bg-line">
      <li>
        {#if card}
          <LayerLink
            href={`/card/${data.region}/${card.id}`}
            class="flex min-h-16 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
          >
            <CardThumb {card} region={data.region} class="w-12 shrink-0" ring alt={card.prefix} />
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="text-xs text-muted"
                >{text().f("now.oshi.latestCard", {
                  rarity: rarityName(text(), card.rarity),
                  attr: attrName(text(), card.attr)
                })}</span
              >
              <span class="truncate font-bold">{card.prefix}</span>
            </span>
            <span class="shrink-0 text-sm font-bold text-hi">{text().t("content.preview")} ›</span>
          </LayerLink>
        {:else}
          <div class="flex min-h-16 items-center gap-3 bg-surf px-3 py-2">
            <CharAvatar id={oshi} size={40} />
            <span class="text-sm text-muted">{loading ? "…" : text().t("now.oshi.noCard")}</span>
          </div>
        {/if}
      </li>
      {#if eventLive}
        <li class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3 py-2 text-sm">
          <span class="text-muted">{text().t("now.oshi.bonus")}</span>
          <span class={["font-bold", isBonus ? "text-hi" : "text-muted"]}
            >{text().t(isBonus ? "now.oshi.bonusYes" : "now.oshi.bonusNo")}</span
          >
        </li>
      {/if}
      {#if birthday}
        <li class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3 py-2 text-sm">
          <span class="text-muted"
            >{text().f("now.oshi.birthday", {
              date: formatMonthDay(
                Date.UTC(2000, birthday.month - 1, birthday.day, 12),
                text().locale
              )
            })}</span
          >
          <span class={["font-mono font-bold", birthday.daysLeft === 0 && "text-now"]}
            >{birthday.daysLeft === 0
              ? text().t("now.oshi.birthdayToday")
              : text().f("now.oshi.daysLeft", { days: birthday.daysLeft })}</span
          >
        </li>
      {/if}
    </ul>
  </Section>
{/if}
