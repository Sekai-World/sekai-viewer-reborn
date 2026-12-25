<script lang="ts">
  import TabProgress from "#lib/components/content/TabProgress.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import Button from "#lib/components/content/Button.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import { characterName, characterShortName } from "#lib/content-labels.js";
  import { formatDateTime, formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import LayerLink from "../LayerLink.svelte";
  import { thumbRegion } from "../me/me-data.js";
  import { useOshiHome, type OshiHomeData } from "./oshi-home.svelte.js";
  import type { OshiProgress } from "./oshi-progress.js";

  let { data, eventLive }: { data: OshiHomeData; eventLive: boolean } = $props();
  const home = useOshiHome(
    () => data,
    () => eventLive
  );
  const account = $derived(local.account(data.region));
  const text = useText();
  const oshi = $derived(home.focus);
  const birthday = $derived(home.birthday);
  const birthdayDate = (id: number) => {
    const date = data.birthdays.find((item) => item.characterId === id);
    return date
      ? formatMonthDay(Date.UTC(2000, date.month - 1, date.day), text().locale, "UTC")
      : "";
  };
  const cards = $derived(home.cards);
  const activity = $derived(home.activity);
  const progress = $derived(oshi === null ? null : home.progress[0]?.stats);
  let allWidth = $state(0);
  const options = $derived([
    { value: "all", label: text().t("now.oshi.group") },
    ...home.ids.map((id) => ({
      value: String(id),
      label: characterName(text(), id),
      shortLabel: characterShortName(text(), id),
      character: id
    }))
  ]);
</script>

{#snippet meters(stats: OshiProgress)}
  <div class="grid grid-cols-2 gap-4">
    {#each [{ labelKey: "now.oshi.cards", have: stats.owned, total: stats.released }, { labelKey: "now.oshi.fourStar", have: stats.fourOwned, total: stats.four }] as row (row.labelKey)}
      <div class="flex flex-col gap-1.5">
        <span class="flex items-baseline justify-between gap-2 text-xs">
          <span class="text-muted">{text().t(row.labelKey)}</span>
          <span class="font-mono font-bold"
            >{row.have}<span class="font-normal text-muted">/{row.total}</span></span
          >
        </span>
        <span class="relative h-1.5 bg-line" aria-hidden="true">
          <span
            class="absolute inset-y-0 left-0 bg-hi"
            style:width="{row.total === 0 ? 0 : (row.have / row.total) * 100}%"
          ></span>
        </span>
      </div>
    {/each}
  </div>
{/snippet}

{#if !local.loaded}
  <div class="h-32 animate-pulse bg-line" aria-hidden="true"></div>
{:else if home.ids.length === 0}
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
  <Section title={text().t("now.oshi.title")} wrap>
    {#snippet action()}
      <a
        href="/characters?oshi=1"
        class="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-hi hover:underline"
      >
        {text().t("layout.viewOshi")}<span aria-hidden="true">›</span>
      </a>
      <Button
        size="sm"
        class="size-11"
        aria-label={text().t("now.oshi.pick")}
        title={text().t("now.oshi.pick")}
        onclick={() => openLayer("oshi")}
      >
        <span aria-hidden="true" class="text-xl">+</span>
      </Button>
    {/snippet}
    {#if home.ids.length > 1}
      <div class="relative min-w-0 overflow-x-auto">
        <!-- Equal-width cells must also fit the translated All label. -->
        <span
          aria-hidden="true"
          class="invisible absolute w-max px-1 text-[13px] font-bold"
          bind:clientWidth={allWidth}>{options[0].label}</span
        >
        <div
          class="**:aria-[checked]:min-h-11"
          style:min-width={`${options.length * Math.max(44, allWidth + 1) + 2}px`}
        >
          <Segmented
            label={text().t("now.oshi.title")}
            {options}
            value={oshi === null ? "all" : String(oshi)}
            onchange={(value) => home.select(value === "all" ? null : Number(value))}
          />
        </div>
      </div>
    {/if}
    {#if oshi !== null}
      <div
        class="flex flex-wrap items-center gap-x-4 gap-y-1 border border-line bg-surf px-3 py-1.5"
      >
        <a
          href={`/characters?c=${oshi}`}
          class="inline-flex min-h-11 min-w-0 items-center gap-2 font-black hover:text-hi"
        >
          <CharacterTag id={oshi} size={40} /><span aria-hidden="true" class="text-hi">›</span>
        </a>
        {#if birthday}
          <span class="text-xs text-muted">
            {text().f("now.oshi.birthday", { date: birthdayDate(oshi) })}
            <strong class={["font-mono", birthday.daysLeft === 0 ? "text-now" : "text-fg"]}
              >{birthday.daysLeft === 0
                ? text().t("now.oshi.birthdayToday")
                : text().f("now.oshi.daysLeft", { days: birthday.daysLeft })}</strong
            >
          </span>
        {/if}
        {#if eventLive}
          <span class={["text-xs font-bold", home.isBonus ? "text-hi" : "text-muted"]}
            >{text().t(home.isBonus ? "now.oshi.bonusYes" : "now.oshi.bonusNo")}</span
          >
        {/if}
      </div>
    {/if}
    <div class="relative flex flex-col gap-3 lg:flex-row lg:gap-5">
      <TabProgress loading={home.loading} fallback />
      {#if cards.length}
        <Section title={text().t("now.oshi.latest")} class="min-w-0 flex-1">
          <ul class="flex gap-2 overflow-x-auto pb-1">
            {#each cards as card (card.id)}
              <li class="max-w-36 min-w-20 flex-1">
                <LayerLink
                  href={`/card/${data.region}/${card.id}`}
                  title={card.prefix}
                  class="press block text-xs font-bold hover:text-hi focus-visible:-outline-offset-2"
                >
                  <CardThumb {card} region={thumbRegion} class="w-full" />
                  <span class="mt-1 line-clamp-2 wrap-anywhere">{card.prefix}</span>
                </LayerLink>
              </li>
            {/each}
          </ul>
        </Section>
      {/if}
      {#if activity.length}
        <Section title={text().t("now.oshi.activity")} class="min-w-0 flex-1">
          <RowList>
            {#each activity as item (`${item.kind}:${item.id}`)}
              <li>
                {#if item.kind === "birthday"}
                  <a href={item.href} class={rowClass("md", true)}>
                    <CharacterTag id={item.id} size={28} class="text-sm font-bold" />
                    <span class="ml-auto text-xs font-bold text-hi"
                      >{text().t("now.oshi.kind.birthday")}</span
                    >
                    <span class="font-mono text-xs text-muted">{birthdayDate(item.id)}</span>
                  </a>
                {:else}
                  <LayerLink href={item.href} class={rowClass("lg", true)} title={item.name}>
                    <span class="flex shrink-0 items-center -space-x-2">
                      {#each item.characters.slice(0, 3) as id (id)}
                        <CharAvatar
                          {id}
                          size={26}
                          alt={characterName(text(), id)}
                          class="ring-1 ring-surf"
                        />
                      {/each}
                    </span>
                    {#if item.characters.length > 3}<span class="font-mono text-xs"
                        >+{item.characters.length - 3}</span
                      >{/if}
                    <span class="min-w-0 flex-1">
                      <span class="flex flex-wrap items-center gap-x-2 text-xs">
                        <span class="font-bold text-hi"
                          >{text().t(`now.oshi.kind.${item.kind}`)}</span
                        >
                        {#if item.kind === "event" || item.kind === "card"}<NotOut />{/if}
                        <span class="font-mono text-muted"
                          >{formatDateTime(item.at, text().locale)}</span
                        >
                      </span>
                      <span class="block truncate text-sm font-bold">{item.name}</span>
                    </span>
                    <span aria-hidden="true" class="text-hi">›</span>
                  </LayerLink>
                {/if}
              </li>
            {/each}
          </RowList>
        </Section>
      {/if}
      {#if !cards.length && !activity.length && !home.failed}
        <Empty aria-busy={home.loading}>{home.loading ? "…" : text().t("now.oshi.noCard")}</Empty>
      {/if}
    </div>
    {#if home.failed}<Empty role="status">{text().t("now.oshi.failed")}</Empty>{/if}
    {#if home.progress.length}
      <details class="border border-line bg-surf">
        <summary class="min-h-11 cursor-pointer p-3 text-sm font-bold marker:text-hi hover:text-hi"
          >{text().t("now.oshi.details")}</summary
        >
        <RowList class={["border-x-0 border-b-0", oshi === null && "max-h-80 overflow-y-auto"]}>
          {#if progress}
            <li class="bg-surf px-3 py-2.5">{@render meters(progress)}</li>
            {#if progress.missingFour.length > 0}
              <li class="flex flex-col gap-2 bg-surf px-3 py-2.5">
                <span class="flex items-baseline justify-between gap-2 text-xs">
                  <span class="text-muted">{text().t("now.oshi.missingFour")}</span>
                  <a
                    href={`/characters?c=${oshi}&tab=cards`}
                    class="inline-flex min-h-11 items-center font-bold text-hi hover:underline"
                    >{text().f("now.oshi.all", { count: progress.missingFour.length })} ›</a
                  >
                </span>
                <ul class="no-scrollbar flex gap-2 overflow-x-auto">
                  {#each progress.missingFour.slice(0, 5) as missing (missing.id)}
                    {@const wanted = account.isWanted(missing.id)}
                    <li class="flex w-14 shrink-0 flex-col gap-1">
                      <LayerLink href={`/card/${data.region}/${missing.id}`} class="block">
                        <CardThumb card={missing} region={thumbRegion} alt={missing.prefix} dim />
                      </LayerLink>
                      <button
                        type="button"
                        aria-pressed={wanted}
                        aria-label={text().f("now.oshi.want", { name: missing.prefix })}
                        class={[
                          "chamfer press min-h-11 text-xs font-bold",
                          wanted ? "bg-ap text-ap-fg" : "text-muted ring-1 ring-line2 ring-inset"
                        ]}
                        use:hit
                        onclick={() => account.toggleWanted(missing.id)}
                        >{text().t("card.want")}</button
                      >
                    </li>
                  {/each}
                </ul>
              </li>
            {/if}
            {#if progress.unread > 0}
              <li>
                <a
                  href={`/characters?c=${oshi}&tab=story`}
                  class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3 py-2 text-sm hover:text-hi"
                >
                  <span class="text-muted">{text().t("now.oshi.unread")}</span>
                  <span class="font-mono font-bold">{progress.unread} ›</span>
                </a>
              </li>
            {/if}
          {:else}
            {#each home.progress as entry (entry.id)}
              <li class="bg-surf">
                <a
                  href={`/characters?c=${entry.id}`}
                  class="grid min-h-12 items-center gap-1 px-3 py-2 text-sm font-bold hover:text-hi focus-visible:-outline-offset-2 sm:grid-cols-[minmax(10rem,1fr)_2fr]"
                >
                  <span class="flex min-w-0 items-center gap-1"
                    ><CharacterTag id={entry.id} size={26} /><span
                      class="text-hi"
                      aria-hidden="true">›</span
                    ></span
                  >
                  {@render meters(entry.stats)}
                </a>
              </li>
            {/each}
          {/if}
        </RowList>
      </details>
    {/if}
  </Section>
{/if}
