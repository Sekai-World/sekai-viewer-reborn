<script lang="ts">
  // Event › Ranking (spec III.2.b): the borders of the top tiers from sekai-api, their speed per
  // hour, and a chart with the NOW line.
  import Section from "#lib/components/content/Section.svelte";
  import { formatDateTime, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import RankingChart from "./RankingChart.svelte";

  let { data, now }: { data: EventDetailData; now: number } = $props();
  const text = useText();

  const event = $derived(data.event);
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const live = $derived(end !== null && now < end);
</script>

{#await data.ranking}
  <div class="flex flex-col gap-3" aria-busy="true">
    <div class="lanes h-48 animate-pulse border border-line bg-bg"></div>
    <div class="h-24 animate-pulse bg-line"></div>
  </div>
{:then ranking}
  {#if ranking.status === "available"}
    <Section
      title={text().t(live ? "event.rank.titleLive" : "event.rank.titleFinal")}
      meta={text().f("event.rank.updated", {
        time: formatDateTime(ranking.updatedAt, text().locale)
      })}
    >
      {#if event.startAt !== null && end !== null}
        <div class="border border-line bg-surf p-2">
          <RankingChart tiers={ranking.tiers} start={event.startAt} {end} {now} />
        </div>
      {/if}
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each ranking.tiers as tier (tier.rank)}
          <li class="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 bg-surf px-3 py-2">
            <span class="font-mono text-sm font-black text-hi">T{tier.rank}</span>
            <span class="font-mono font-bold">{formatNumber(tier.score, text().locale)}</span>
            <span class="font-mono text-xs text-muted">
              {#if live && tier.speed !== null}
                {text().f("event.rank.speed", {
                  value: formatNumber(Math.round(tier.speed), text().locale)
                })}
              {/if}
            </span>
          </li>
        {/each}
      </ul>
      <p class="text-xs text-muted">{text().t("event.rank.note")}</p>
    </Section>
  {:else}
    <p class="lanes border border-dashed border-line2 p-5 text-sm text-muted">
      {text().t("event.rank.unavailable")}
    </p>
  {/if}
{/await}
