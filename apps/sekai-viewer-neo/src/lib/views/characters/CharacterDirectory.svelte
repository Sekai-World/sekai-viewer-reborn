<script lang="ts">
  import { characterColor, unitCodes, unitMembers, type Region } from "@platform/sekai-domain";
  import { SvelteSet } from "svelte/reactivity";
  import PinButton from "#lib/components/PinButton.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import { nearImage } from "#lib/components/content/near-image.js";
  import QueuedImage from "#lib/components/content/QueuedImage.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { characterName, unitLogo, unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import LayerLink from "../LayerLink.svelte";

  let { region, oshiOnly = false }: { region: Region; oshiOnly?: boolean } = $props();
  const text = useText();
  const failed = new SvelteSet<string>();

  // All portraits are 840px tall. The singers are 240px wide instead of 376px, so
  // scale by height from a four-column tile (three gaps and two 1px insets per tile).
  // My oshi mixes both sizes in equal columns: use the tile's inner width, keeping
  // at least the top 300px of the artwork in view just before each column change.
  const portraitHeight = $derived(
    oshiOnly
      ? "h-[calc(100cqw*840/376)] max-h-[280%]"
      : "h-[calc(((100cqw-1.125rem)/4-2px)*840/376)]"
  );
</script>

{#snippet portrait(id: number)}
  {@const src = assets.characterSelect(id)}
  <li>
    <a
      href={`/characters?c=${id}`}
      class="press chamfer flex h-full flex-col bg-surf text-center text-xs font-bold ring-1 ring-line ring-inset hover:text-hi hover:ring-hi xl:text-sm"
    >
      <span
        class={[
          "lanes relative m-px mb-0 flex h-24 items-center justify-center overflow-hidden sm:h-28 xl:h-32",
          oshiOnly && "@container"
        ]}
      >
        {#if failed.has(src)}
          <CharAvatar {id} size={56} />
        {:else}
          {#key src}
            <QueuedImage
              {src}
              alt=""
              class={["absolute top-0 w-auto max-w-none", portraitHeight]}
              onerror={() => failed.add(src)}
            />
          {/key}
        {/if}
      </span>
      <span class="mx-px h-1.5" style:background={characterColor(id)}></span>
      <span class="grid flex-1 place-items-center px-1 py-1.5 text-balance wrap-anywhere"
        >{characterName(text(), id)}</span
      >
    </a>
  </li>
{/snippet}

{#if oshiOnly}
  <Section level={2} title={text().t("me.oshi.title")} wrap>
    {#snippet action()}
      <PinButton destination="oshi" />
    {/snippet}
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button
        size="lg"
        variant={local.data.oshi.length ? "secondary" : "primary"}
        onclick={() => openLayer("oshi")}
      >
        {text().t("me.oshi.pick")}
      </Button>
      <a
        href="/characters"
        class="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-hi hover:underline"
      >
        {text().t("characters.directory")}<span aria-hidden="true">›</span>
      </a>
    </div>
    {#if local.data.oshi.length}
      {@const cards = `/library?${new URLSearchParams({ cat: "cards", c: local.data.oshi.join(",") })}`}
      <ul class="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
        {#each local.data.oshi as id (id)}
          {@render portrait(id)}
        {/each}
      </ul>
      <div class="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button size="lg" variant="primary" href={cards}>{text().t("layout.oshiCards")}</Button>
        <Button size="lg" href={`${cards}&rarity=rarity_4`}>{text().t("layout.oshiFour")}</Button>
      </div>
    {/if}
  </Section>
{:else}
  {#snippet oshiLink()}
    <a
      href="/characters?oshi=1"
      class="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-hi hover:underline"
    >
      {text().t(local.data.oshi.length ? "layout.viewOshi" : "me.oshi.title")}<span
        aria-hidden="true">›</span
      >
    </a>
  {/snippet}
  <div class="grid gap-x-6 gap-y-4 md:grid-cols-2">
    {#if local.data.oshi.length}
      <Section level={2} title={text().t("me.oshi.title")} class="col-span-full min-w-0">
        {#snippet action()}{@render oshiLink()}{/snippet}
        <ul class="-m-1 flex gap-2 overflow-x-auto p-1">
          {#each local.data.oshi as id (id)}
            <li class="shrink-0">
              <a
                href={`/characters?c=${id}`}
                class="press chamfer flex min-h-12 items-center gap-2 bg-surf px-2 pr-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi hover:ring-hi"
              >
                <CharAvatar {id} size={36} />
                {characterName(text(), id)}
              </a>
            </li>
          {/each}
        </ul>
      </Section>
    {:else}
      <div class="col-span-full -mb-4 justify-self-end">{@render oshiLink()}</div>
    {/if}

    {#each unitCodes as unit (unit)}
      {@const title = unitName(text(), unit)}
      {@const logo = unitLogo(unit)}
      <Section level={2} {title} wrap class="min-w-0 [&>div:first-child]:relative">
        {#snippet action()}
          <LayerLink
            href={`/unit/${region}/${unit}`}
            aria-label={title}
            class="flex min-h-11 shrink-0 items-center gap-2 text-hi after:absolute after:inset-0 hover:after:bg-hi/5"
          >
            {#if logo}
              <img
                use:nearImage={logo}
                alt=""
                class="h-10 w-24 object-contain dark:bg-white dark:p-1"
              />
            {/if}
            <span aria-hidden="true" class="text-xl font-black">›</span>
          </LayerLink>
        {/snippet}
        <ul
          class={[
            "@container grid flex-1 gap-1.5",
            unit === "piapro" ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-4"
          ]}
        >
          {#each unitMembers[unit] as id (id)}
            {@render portrait(id)}
          {/each}
        </ul>
      </Section>
    {/each}
  </div>
{/if}
