<script lang="ts">
  // Ranking borders over the event's period: one line per tier and the accent NOW line, the
  // judgment line of the playfield (spec V).
  import type { RankingTier } from "#lib/server/loaders/events.js";
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { shortPoints } from "./event-data.js";

  let {
    tiers,
    start,
    end,
    now,
    class: className = ""
  }: {
    tiers: readonly RankingTier[];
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
  const top = $derived(Math.max(1, ...tiers.map((tier) => tier.score)) * 1.05);
  const x = (at: number): number =>
    pad.left + (Math.min(Math.max(at - start, 0), span) / span) * plotWidth;
  const y = (score: number): number => pad.top + plotHeight - (score / top) * plotHeight;

  const lines = $derived(
    tiers.map((tier, index) => ({
      rank: tier.rank,
      opacity: 1 - index * (0.6 / Math.max(1, tiers.length - 1)),
      path: tier.points
        .map((point) => `${x(point.at).toFixed(1)},${y(point.score).toFixed(1)}`)
        .join(" "),
      last: tier.points.at(-1)
    }))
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

<svg
  viewBox="0 0 {width} {height}"
  class={["w-full", className]}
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
      <text x={x(day)} y={height - 6} text-anchor="middle" class="fill-muted font-mono text-[10px]"
        >{formatMonthDay(day, text().locale)}</text
      >
    {/if}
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
