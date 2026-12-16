<script lang="ts">
  // Library › News: the game's notices, newest first, by tag. A notice opens the game's own
  // page (or the site it names) in a new tab.
  import Chip from "#lib/components/content/Chip.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import { extraHref, newsTags, parseExtraQuery, type NewsQuery } from "../extra/extra-query.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "news" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "news"
      ? (parseExtraQuery("news", pending.searchParams) as NewsQuery)
      : data.query
  );
  const go = (change: Partial<NewsQuery>): void =>
    navigate(extraHref({ ...query, ...change }), { replace: true, reset: false });

  const tagLabels = {
    information: { labelKey: "news.tag.information" },
    event: { labelKey: "news.tag.event" },
    gacha: { labelKey: "news.tag.gacha" },
    music: { labelKey: "news.tag.music" },
    campaign: { labelKey: "news.tag.campaign" },
    bug: { labelKey: "news.tag.bug" },
    update: { labelKey: "news.tag.update" }
  } as const;
  const period = (startAt: number, endAt: number | null): string =>
    endAt === null
      ? formatDate(startAt, text().locale)
      : `${formatDate(startAt, text().locale)} – ${formatDate(endAt, text().locale)}`;
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-1.5">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("news.tags")}>
      <Chip pressed={query.tag === null} onclick={() => go({ tag: null })}
        >{text().t("news.tag.all")}</Chip
      >
      {#each newsTags as tag (tag)}
        <Chip
          pressed={query.tag === tag}
          onclick={() => go({ tag: query.tag === tag ? null : tag })}
          >{text().t(tagLabels[tag].labelKey)}</Chip
        >
      {/each}
    </div>
    <span class="ml-auto font-mono text-xs text-muted" role="status"
      >{text().f("news.count", { count: data.page.total })}</span
    >
  </div>

  <div data-results>
    {#if data.page.items.length === 0}
      <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
        {text().t("content.empty")}
      </p>
    {:else}
      <ul class="grid grid-cols-1 gap-px border border-line bg-line">
        {#each data.page.items as item (item.id)}
          <li>
            <svelte:element
              this={item.url ? "a" : "div"}
              href={item.url ?? undefined}
              target={item.url ? "_blank" : undefined}
              rel={item.url ? "noopener noreferrer" : undefined}
              class={[
                "flex min-h-14 items-center gap-3 bg-surf px-4 py-2",
                item.url && "hover:text-hi"
              ]}
            >
              <span
                class="w-20 shrink-0 border border-line2 px-1.5 py-0.5 text-center text-[11px] font-bold"
                >{text().t(tagLabels[item.tag].labelKey)}</span
              >
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="line-clamp-2 font-bold">{item.title}</span>
                <span class="font-mono text-xs text-muted">{period(item.startAt, item.endAt)}</span>
              </span>
              {#if item.url}
                <span class="sr-only">{text().t("news.opensNewTab")}</span>
                <span aria-hidden="true" class="shrink-0 text-muted">↗</span>
              {/if}
            </svelte:element>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
