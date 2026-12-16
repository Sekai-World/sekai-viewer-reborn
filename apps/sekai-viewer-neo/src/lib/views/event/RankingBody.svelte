<script lang="ts">
  // Event › Ranking once the snapshot is in: the top 100 with their leader cards, or every border
  // with its speed per hour; and a chart of the ranks the visitor picks, with the NOW line and,
  // while the event runs, a forecast to its end with its likely range. The list and the chart's
  // ranks live in the view's URL (`?list=borders`, `?chart=10,100`).
  import { untrack } from "svelte";
  import type { RankingPoint } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatDateTime, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { EventDetailData, RankingTier } from "#lib/server/loaders/events.js";
  import ShowMore from "#lib/views/library/ShowMore.svelte";
  import { useView, withParam } from "../view-context.js";
  import RankingChart from "./RankingChart.svelte";
  import {
    chartParam,
    chartRankOptions,
    gapAbove,
    linearProjection,
    loadRankingForecast,
    loadRankingGraph,
    parseChartRanks,
    toggleChartRank,
    type RankingSeries
  } from "./ranking-data.js";
  import { monotoneForecasts, type RankingForecast } from "./ranking-forecast.js";

  let {
    data,
    updatedAt,
    tiers,
    now
  }: { data: EventDetailData; updatedAt: number; tiers: readonly RankingTier[]; now: number } =
    $props();
  const text = useText();
  const view = useView();

  const event = $derived(data.event);
  const region = $derived(data.region);
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const live = $derived(end !== null && now < end);

  type List = "top" | "borders";
  const list: List = $derived(
    view.url().searchParams.get("list") === "borders" ? "borders" : "top"
  );
  const setList = (value: List): void =>
    view.setUrl(withParam(view.url(), "list", value === "top" ? null : value));

  const top = $derived(tiers.filter((tier) => tier.rank <= 100));
  const borders = $derived(tiers.filter((tier) => tier.rank >= 100));
  /** Rows of the top 100 at a time. */
  const RANK_BATCH = 10;
  let limit = $state(RANK_BATCH);

  const options = $derived(chartRankOptions(tiers));
  const chosen = $derived(parseChartRanks(view.url().searchParams.get("chart"), options));
  // Graphs by `region/event/rank`: points, null when it failed, missing while it loads.
  const graphs = $state<Record<string, readonly RankingPoint[] | null>>({});
  const toggle = (rank: number): void => {
    const key = `${region}/${event.id}/${rank}`;
    if (graphs[key] === null) delete graphs[key];
    view.setUrl(withParam(view.url(), "chart", chartParam(toggleChartRank(chosen, rank), options)));
  };
  const clearChart = (): void => {
    view.setUrl(withParam(view.url(), "chart", chartParam([], options)));
  };
  $effect(() => {
    for (const rank of chosen) {
      const key = `${region}/${event.id}/${rank}`;
      if (untrack(() => key in graphs)) continue;
      loadRankingGraph(region, event.id, rank).then(
        (points) => (graphs[key] = points),
        () => (graphs[key] = null)
      );
    }
  });
  const series = $derived(
    [...chosen]
      .sort((a, b) => a - b)
      .flatMap((rank): RankingSeries[] => {
        const points = graphs[`${region}/${event.id}/${rank}`];
        return points ? [{ rank, points }] : [];
      })
  );
  const chartLoading = $derived(
    chosen.some((rank) => !(`${region}/${event.id}/${rank}` in graphs))
  );
  // While the event runs: each chosen rank's forecast (null when it failed), by the graphs' key.
  const forecasts = $state<Record<string, RankingForecast | null>>({});
  $effect(() => {
    if (!live) return;
    for (const rank of chosen) {
      const key = `${region}/${event.id}/${rank}`;
      if (untrack(() => key in forecasts)) continue;
      loadRankingForecast(region, event.id, rank).then(
        (forecast) => (forecasts[key] = forecast),
        () => (forecasts[key] = null)
      );
    }
  });
  // No rank's forecast above a higher place's; a failed forecast keeps the straight line at the
  // last day's speed.
  const forecastByRank = $derived(
    new Map(
      monotoneForecasts(
        series.flatMap((line) => {
          const forecast = forecasts[`${region}/${event.id}/${line.rank}`];
          return forecast && forecast.path.length > 1 ? [forecast] : [];
        })
      ).map((forecast) => [forecast.rank, forecast])
    )
  );
  const projections = $derived(
    live && end !== null
      ? series.flatMap((line): RankingSeries[] => {
          const forecast = forecastByRank.get(line.rank);
          if (forecast) return [{ rank: line.rank, points: forecast.path }];
          if (forecasts[`${region}/${event.id}/${line.rank}`] !== null) return [];
          const points = linearProjection(line.points, end);
          return points ? [{ rank: line.rank, points }] : [];
        })
      : []
  );
  const ranges = $derived(
    live
      ? [...forecastByRank.values()].flatMap((forecast) =>
          forecast.p10 !== null && forecast.p90 !== null
            ? [{ rank: forecast.rank, low: forecast.p10, high: forecast.p90 }]
            : []
        )
      : []
  );
</script>

<Section
  title={text().t(live ? "event.rank.titleLive" : "event.rank.titleFinal")}
  meta={text().f("event.rank.updated", {
    time: formatDateTime(updatedAt, text().locale)
  })}
>
  {#if top.length > 0 && borders.length > 0}
    <Segmented
      label={text().t("event.rank.list")}
      options={[
        { value: "top", label: text().t("event.rank.top") },
        { value: "borders", label: text().t("event.rank.borders") }
      ]}
      value={list}
      onchange={setList}
    />
  {/if}
  {#if list === "top" && top.length > 0}
    <ol class="flex flex-col gap-px border border-line bg-line">
      {#each top.slice(0, limit) as tier, index (tier.rank)}
        {@const gap = live ? gapAbove(top, index) : null}
        <li class="grid grid-cols-[2rem_2.5rem_1fr_auto] items-center gap-2.5 bg-surf px-3 py-1.5">
          <span class="text-right font-mono text-sm font-black text-hi">{tier.rank}</span>
          {#if tier.card?.assetBundleName}
            <CardThumb card={tier.card} trained={tier.card.trained} {region} class="size-10" />
          {:else}
            <span class="size-10 bg-line" aria-hidden="true"></span>
          {/if}
          <span class="truncate text-sm font-bold">{tier.name ?? "—"}</span>
          <span class="flex flex-col items-end">
            <span class="font-mono text-sm font-bold"
              >{formatNumber(tier.score, text().locale)}</span
            >
            {#if gap !== null}
              <span class="font-mono text-[11px] text-muted"
                >{text().f("event.rank.gap", { value: formatNumber(gap, text().locale) })}</span
              >
            {/if}
          </span>
        </li>
      {/each}
    </ol>
    <ShowMore
      list={{
        items: top.slice(0, limit),
        hasNext: limit < top.length,
        loading: false,
        failed: false,
        total: top.length,
        more: async () => {
          limit += RANK_BATCH;
        }
      }}
    />
  {:else}
    <ul class="flex flex-col gap-px border border-line bg-line">
      {#each borders.length > 0 ? borders : tiers as tier (tier.rank)}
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
  {/if}
</Section>

{#if event.startAt !== null && end !== null && options.length > 0}
  <Section title={text().t("event.rank.chartTitle")}>
    <div class="relative border border-line bg-surf p-2" aria-busy={chartLoading}>
      {#if chartLoading}
        <span class="nav-progress absolute inset-x-0 top-0 h-0.75" aria-hidden="true"></span>
      {/if}
      {#if series.length > 0}
        <RankingChart {series} {projections} {ranges} start={event.startAt} {end} {now} />
      {:else if chartLoading || chosen.length === 0}
        <div class="lanes h-48"></div>
      {:else}
        <p class="lanes p-5 text-sm text-muted">{text().t("event.rank.chartFailed")}</p>
      {/if}
    </div>
    <div
      class="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:-mx-5 lg:px-5"
      role="group"
      aria-label={text().t("event.rank.chartRanks")}
    >
      {#each options as rank (rank)}
        <Chip pressed={chosen.includes(rank)} onclick={() => toggle(rank)} class="font-mono"
          >T{rank}</Chip
        >
      {/each}
    </div>
    <button
      type="button"
      class="press self-start px-2 py-1 text-xs font-bold text-muted hover:text-hi disabled:opacity-40"
      disabled={chosen.length === 0}
      onclick={clearChart}>{text().t("event.rank.chartClear")}</button
    >
  </Section>
{/if}
