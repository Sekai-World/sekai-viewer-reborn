<script lang="ts">
  // Ranking scores over the event's period: one line per rank and the accent NOW line, the
  // judgment line of the playfield (spec V). `projections` draws a dashed line per rank from its
  // last point to the end, such as a forecast; `ranges` a bracket at the end from its low to its
  // high final.
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { shortPoints } from "./event-data.js";
  import type { RankingSeries } from "./ranking-data.js";

  let {
    series,
    projections = [],
    ranges = [],
    start,
    end,
    now,
    class: className = ""
  }: {
    series: readonly RankingSeries[];
    /** Dashed lines, matched to `series` by rank. */
    projections?: readonly RankingSeries[];
    /** Likely finals, matched to `series` by rank. */
    ranges?: readonly { readonly rank: number; readonly low: number; readonly high: number }[];
    start: number;
    end: number;
    now: number;
    class?: string;
  } = $props();
  const text = useText();

  const width = 600;
  const height = 240;
  const pad = { left: 56, right: 44, top: 12, bottom: 24 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;

  const span = $derived(Math.max(1, end - start));
  const top = $derived(
    Math.max(
      1,
      ...[...series, ...projections].flatMap((line) => line.points.map((point) => point.score)),
      ...ranges.map((range) => range.high)
    ) * 1.05
  );
  const x = (at: number): number =>
    pad.left + (Math.min(Math.max(at - start, 0), span) / span) * plotWidth;
  const y = (score: number): number => pad.top + plotHeight - (score / top) * plotHeight;
  const path = (points: RankingSeries["points"]): string =>
    points.map((point) => `${x(point.at).toFixed(1)},${y(point.score).toFixed(1)}`).join(" ");

  // Lines fade from the highest place down; a projection takes its rank's line's opacity.
  const opacity = $derived.by(() => {
    const ranks = [...new Set(series.map((line) => line.rank))].sort((a, b) => a - b);
    const step = 0.6 / Math.max(1, ranks.length - 1);
    return new Map(ranks.map((rank, index) => [rank, 1 - index * step]));
  });
  const lines = $derived(
    series.map((line) => ({
      rank: line.rank,
      opacity: opacity.get(line.rank) ?? 1,
      path: path(line.points),
      last: line.points.at(-1)
    }))
  );
  const dashed = $derived(
    projections.map((line) => ({
      rank: line.rank,
      opacity: opacity.get(line.rank) ?? 1,
      path: path(line.points)
    }))
  );
  const endX = pad.left + plotWidth;
  const brackets = $derived(
    ranges.map((range) => {
      const high = y(range.high).toFixed(1);
      const low = y(range.low).toFixed(1);
      return {
        rank: range.rank,
        opacity: opacity.get(range.rank) ?? 1,
        path: `M${endX - 3},${high} h6 M${endX},${high} V${low} M${endX - 3},${low} h6`
      };
    })
  );
  // Grid lines at round steps (1, 2 or 5 × a power of ten), about four of them.
  const grid = $derived.by(() => {
    const highest = top / 1.05;
    const rough = highest / 4;
    const power = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
    const step = ([1, 2, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
    return Array.from({ length: Math.floor(highest / step) }, (_, index) => (index + 1) * step);
  });
  const days = $derived(
    Array.from(
      { length: Math.floor(span / 86_400_000) + 1 },
      (_, index) => start + index * 86_400_000
    )
  );
  const nowX = $derived(now > start && now < end ? x(now) : null);
</script>

<div class={["flex flex-col gap-1", className]}>
  <svg
    viewBox="0 0 {width} {height}"
    class="w-full"
    role="img"
    aria-label={text().t("event.rank.chartLabel")}
  >
    {#each grid as value (value)}
      <line
        x1={pad.left}
        x2={width - pad.right}
        y1={y(value)}
        y2={y(value)}
        stroke="var(--line)"
        stroke-width="1"
      />
      <text
        x={pad.left - 6}
        y={y(value) + 4}
        text-anchor="end"
        class="fill-muted font-mono text-[10px]">{shortPoints(value, text().locale)}</text
      >
    {/each}
    <line
      x1={pad.left}
      x2={width - pad.right}
      y1={pad.top + plotHeight}
      y2={pad.top + plotHeight}
      stroke="var(--line2)"
    />
    {#each days as day, index (day)}
      {#if index % Math.max(1, Math.ceil(days.length / 6)) === 0}
        <text
          x={x(day)}
          y={height - 6}
          text-anchor="middle"
          class="fill-muted font-mono text-[10px]">{formatMonthDay(day, text().locale)}</text
        >
      {/if}
    {/each}
    {#each dashed as line (line.rank)}
      <polyline
        points={line.path}
        fill="none"
        stroke="var(--hi)"
        stroke-opacity={line.opacity}
        stroke-width="1.5"
        stroke-dasharray="4 4"
      />
    {/each}
    {#each brackets as range (range.rank)}
      <path
        d={range.path}
        fill="none"
        stroke="var(--hi)"
        stroke-opacity={range.opacity}
        stroke-width="1.5"
      />
    {/each}
    {#each lines as line (line.rank)}
      <polyline
        points={line.path}
        fill="none"
        stroke="var(--hi)"
        stroke-opacity={line.opacity}
        stroke-width="2"
        stroke-linejoin="round"
      />
      {#if line.last}
        <text
          x={x(line.last.at) + 4}
          y={y(line.last.score) + 4}
          class="fill-fg font-mono text-[10px] font-bold">T{line.rank}</text
        >
      {/if}
    {/each}
    {#if nowX !== null}
      <line
        x1={nowX}
        x2={nowX}
        y1={pad.top}
        y2={pad.top + plotHeight}
        stroke="var(--now)"
        stroke-width="2"
      />
      <text x={nowX + 4} y={pad.top + 10} class="fill-now font-mono text-[10px] font-bold"
        >{text().t("event.now")}</text
      >
    {/if}
  </svg>
  {#if dashed.length > 0}
    <p class="flex items-center gap-1.5 self-end px-1 text-[11px] text-muted">
      <svg class="h-2 w-5" viewBox="0 0 20 8" aria-hidden="true">
        <line
          x1="0"
          x2="20"
          y1="4"
          y2="4"
          stroke="var(--hi)"
          stroke-width="1.5"
          stroke-dasharray="4 4"
        />
      </svg>
      {text().t("event.rank.projection")}
    </p>
  {/if}
</div>
