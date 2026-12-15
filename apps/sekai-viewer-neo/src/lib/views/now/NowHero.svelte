<script lang="ts">
  // The event hero of Now (spec II.1): the current event with ON AIR, its day, a countdown and
  // its progress; without one, the latest event. The playfield behind it: perspective lanes, the
  // judgment line and falling notes, one in the accent (spec V).
  import { eventPhase, eventProgress, type EventSummary } from "@platform/sekai-domain";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import { eventTypeName, unitName } from "#lib/content-labels.js";
  import { formatDate, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import LayerLink from "../LayerLink.svelte";

  let { event, region, now }: { event: EventSummary; region: string; now: number } = $props();
  const text = useText();

  const phase = $derived(eventPhase(event, now));
  const live = $derived(phase === "ongoing");
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const left = $derived(end === null ? null : remaining(end, now));
  const progress = $derived(
    event.startAt !== null && end !== null ? eventProgress(event.startAt, end, now) : null
  );
  const href = $derived(`/event/${region}/${event.id}`);
</script>

<section
  class="lanes relative overflow-hidden bg-hero text-white"
  aria-label={text().t(live ? "now.hero.current" : "now.hero.latest")}
>
  <svg
    class="pointer-events-none absolute inset-y-0 right-0 h-full w-3/5 opacity-50"
    viewBox="0 0 300 200"
    preserveAspectRatio="xMaxYMid slice"
    aria-hidden="true"
  >
    {#each [-2, -1, 0, 1, 2] as lane (lane)}
      <line
        x1={150 + lane * 14}
        y1="0"
        x2={150 + lane * 70}
        y2="200"
        stroke="white"
        stroke-opacity="0.35"
      />
    {/each}
    <line x1="0" y1="168" x2="300" y2="168" stroke="white" stroke-width="2" stroke-opacity="0.8" />
    <rect x="96" y="120" width="40" height="7" fill="white" fill-opacity="0.85" />
    <rect x="178" y="70" width="28" height="5" fill="white" fill-opacity="0.7" />
    <rect x="150" y="140" width="46" height="8" fill="var(--now)" />
  </svg>

  <div class="relative flex flex-col gap-2 p-5 lg:p-6">
    <div class="flex flex-wrap items-center gap-2 text-xs">
      {#if live}
        <OnAir
          label={progress
            ? text().f("now.hero.onAirDay", { day: progress.day })
            : text().t("content.onAir")}
        />
      {:else}
        <span class="border border-white/50 px-2 py-0.5 font-mono font-bold"
          >{text().t(phase === "aggregating" ? "now.hero.tallying" : "now.hero.latestBadge")}</span
        >
      {/if}
      <span class="text-white/80"
        >{[
          event.unit && event.unit !== "none" ? unitName(text(), event.unit) : null,
          eventTypeName(text(), event.eventType)
        ]
          .filter(Boolean)
          .join(" · ")}</span
      >
    </div>
    <h2 class="max-w-[36ch] text-2xl/tight font-black lg:text-3xl/tight">
      <LayerLink {href} class="hover:underline">{event.name}</LayerLink>
    </h2>
    {#if live && left}
      <p class="flex items-baseline gap-2">
        <span class="font-display text-4xl font-black italic lg:text-5xl"
          >{text().f("now.hero.countdown", { days: left.days, clock: left.clock })}</span
        >
        <span class="text-sm text-white/80">{text().t("now.hero.untilEnd")}</span>
      </p>
      {#if progress}
        <div
          class="relative h-1.5 max-w-md bg-white/25"
          role="progressbar"
          aria-label={text().t("now.hero.progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.fraction * 100)}
        >
          <span class="absolute inset-y-0 left-0 bg-white" style:width="{progress.fraction * 100}%"
          ></span>
        </div>
      {/if}
    {:else}
      <p class="font-mono text-sm text-white/80">
        {text().f("now.hero.ended", { date: formatDate(end, text().locale) })}
      </p>
    {/if}
  </div>
</section>
