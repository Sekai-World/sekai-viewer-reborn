<script lang="ts">
  import { untrack } from "svelte";
  import Section from "#lib/components/content/Section.svelte";
  // The days around today (desktop D1): lanes of events and gachas as long notes, virtual lives
  // and birthdays as short notes, and the accent NOW line as the judgment line (spec V). Ten days
  // are in view; dragging, scrolling sideways, ← → and the header's buttons move through the rest,
  // while the lanes' names and the notes' names stay in view.
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import { characterName, characterShortName } from "#lib/content-labels.js";
  import { formatDateTime, formatMonthDay, formatTime } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import type { NowData } from "#lib/server/loaders/now.js";
  import LayerLink from "../LayerLink.svelte";
  import { motionOn } from "#lib/motion/motion-on.js";
  import { dragScroll } from "./drag-scroll.js";
  import {
    barRows,
    birthdayMarks,
    byNearness,
    clampView,
    DAY_MS,
    homeView,
    markRows,
    scheduleTicks,
    VIEW_MS
  } from "./week-timeline.js";

  let { data, now }: { data: NowData; now: number } = $props();
  const text = useText();

  const GACHA_ROWS = 4;
  const GLIDE_MS = 500;
  /** Browsers may stop a pixel short of the end; a pixel is up to 22 minutes. */
  const EDGE_MS = 30 * 60_000;
  const from = $derived(data.window.from);
  const to = $derived(data.window.to);
  const span = $derived(to - from);
  const pct = (at: number): number => ((Math.min(Math.max(at, from), to) - from) / span) * 100;
  const ticks = $derived(scheduleTicks(data.window, displayTimeZone.current));
  const days = $derived(ticks.filter(({ hour }) => hour === 0));

  type Long = {
    key: string;
    href: string;
    label: string;
    start: number;
    end: number;
    title: string;
  };
  const long = (start: number | null, end: number | null) => ({
    start: start ?? from,
    end: end ?? to
  });
  const events: Long[] = $derived(
    data.timelineEvents.map((event) => {
      return {
        key: `e${event.id}`,
        href: `/event/${data.region}/${event.id}`,
        label: event.name,
        title: `${event.name} · ${formatDateTime(event.startAt, text().locale)} → ${formatDateTime(
          event.aggregateAt ?? event.closedAt,
          text().locale
        )}`,
        ...long(event.startAt, event.aggregateAt ?? event.closedAt)
      };
    })
  );
  const gachas: Long[] = $derived(
    data.windowGachas.map((gacha) => ({
      key: `g${gacha.id}`,
      href: `/gacha/${data.region}/${gacha.id}`,
      label: gacha.name,
      title: `${gacha.name} · ${formatDateTime(gacha.startAt, text().locale)} → ${formatDateTime(
        gacha.endAt,
        text().locale
      )}`,
      ...long(gacha.startAt, gacha.endAt)
    }))
  );
  const lives = $derived(
    data.lives.filter((live) => live.showAt !== null && live.showAt >= from && live.showAt < to)
  );
  const birthdays = $derived(birthdayMarks(data.birthdays, data.window));
  // A time is 52 px wide; a birthday has an avatar and a name for each character.
  const liveRows = $derived(
    markRows(lives.map((live) => ({ at: live.showAt ?? from, widthPx: 54 })))
  );
  const birthdayRows = $derived(
    markRows(
      birthdays.map(({ at, characterIds }) => ({ at, widthPx: 20 + characterIds.length * 70 }))
    )
  );
  const ROW_PX = 36;
  const rowTop = (row: number): string => `${6 + row * ROW_PX}px`;
  const laneHeight = (rows: readonly number[]): string => `${44 + Math.max(0, ...rows) * ROW_PX}px`;

  // The part in view, as the time at its left edge.
  let scroller = $state<HTMLElement>();
  let view = $state(untrack(() => homeView(data.now, data.window)));
  const home = $derived(homeView(now, data.window));
  const away = $derived(Math.abs(view - home) > DAY_MS / 2);
  const viewWidth = (node: HTMLElement): number =>
    node.clientWidth - (node.querySelector<HTMLElement>("[data-lane-name]")?.offsetWidth ?? 0);
  // Where the last move leads: another one during its glide goes on from there.
  let aim = { at: 0, until: 0 };
  const step = (by: number): void => show((performance.now() < aim.until ? aim.at : view) + by);
  const show = (at: number, glide = true): void => {
    if (!scroller) return;
    aim = { at: clampView(at, data.window), until: performance.now() + GLIDE_MS };
    scroller.scrollTo({
      left: ((aim.at - from) / VIEW_MS) * viewWidth(scroller),
      behavior: glide && motionOn() ? "smooth" : "instant"
    });
  };
  // A new size, or appearing at all, keeps the time in view.
  const keepView = (node: HTMLElement): (() => void) => {
    view = homeView(data.now, data.window);
    const observer = new ResizeObserver(() => {
      if (node.clientWidth > 0) show(view, false);
    });
    observer.observe(node);
    return () => observer.disconnect();
  };
  const onscroll = (): void => {
    if (!scroller || scroller.clientWidth === 0) return;
    view = from + (scroller.scrollLeft / viewWidth(scroller)) * VIEW_MS;
  };
  const onkeydown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "ArrowLeft") step(-DAY_MS);
    else if (event.key === "ArrowRight") step(DAY_MS);
    else if (event.key === "Home") show(home);
    else return;
    event.preventDefault();
  };
  const nowPct = $derived(now > from && now < to ? pct(now) : null);

  const lanes = $derived([
    { key: "events", label: text().t("now.timeline.events"), rows: barRows(events) },
    {
      key: "gachas",
      label: text().t("now.timeline.gachas"),
      rows: barRows([...gachas].sort(byNearness(data.now)), GACHA_ROWS)
    }
  ]);
</script>

{#snippet laneName(name: string)}
  <span
    data-lane-name
    class="sticky left-0 z-10 border-r border-line bg-surf px-3 py-2 text-xs font-bold text-muted"
    >{name}</span
  >
{/snippet}

{#snippet moves()}
  {#if away}
    <button
      type="button"
      class="press -my-1.5 h-11 px-3 font-mono text-xs font-black hover:text-hi"
      onclick={() => {
        // The button leaves once the timeline is back; the focus stays here.
        scroller?.focus({ preventScroll: true });
        show(home);
      }}>{text().t("now.timeline.now")}</button
    >
  {/if}
  <span class="font-mono text-xs text-muted"
    >{formatMonthDay(view, text().locale)} — {formatMonthDay(view + VIEW_MS, text().locale)}</span
  >
  <span class="-my-1.5 -mr-3 flex">
    <button
      type="button"
      class="press grid size-11 place-items-center text-lg not-aria-disabled:hover:text-hi aria-disabled:opacity-40"
      aria-label={text().t("now.timeline.earlier")}
      aria-disabled={view <= from + EDGE_MS}
      onclick={() => step(-VIEW_MS / 2)}>‹</button
    >
    <button
      type="button"
      class="press grid size-11 place-items-center text-lg not-aria-disabled:hover:text-hi aria-disabled:opacity-40"
      aria-label={text().t("now.timeline.later")}
      aria-disabled={view >= to - VIEW_MS - EDGE_MS}
      onclick={() => step(VIEW_MS / 2)}>›</button
    >
  </span>
{/snippet}

<Section title={text().t("now.timeline.title")} action={moves}>
  <!-- A focusable scroller: the arrow keys move it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={scroller}
    {@attach keepView}
    {@attach dragScroll}
    {onscroll}
    {onkeydown}
    role="group"
    aria-label={text().t("now.timeline.title")}
    tabindex="0"
    class="no-scrollbar cursor-grab scroll-pl-30 overflow-x-auto overscroll-x-contain border border-line bg-surf data-dragging:cursor-grabbing data-dragging:select-none"
  >
    <div class="relative" style:width="calc(7.5rem + (100% - 7.5rem) * {span / VIEW_MS})">
      <div class="pointer-events-none absolute inset-y-0 right-0 left-30" aria-hidden="true">
        {#each ticks as { at, hour } (at)}
          <span
            class={[
              "absolute bottom-0 border-l",
              hour === 0 ? "top-0 border-line2" : "top-6 border-dashed",
              hour === 12 && "border-line2/75",
              (hour === 6 || hour === 18) && "border-line2/45"
            ]}
            style:left="{pct(at)}%"
          ></span>
        {/each}
      </div>
      <div class="grid grid-cols-[7.5rem_1fr] border-b border-line">
        {@render laneName("")}
        <div class="relative h-7 overflow-hidden">
          {#each days as { at } (at)}
            <span
              class="absolute top-0 h-full pl-1.25 font-mono text-[11px]/7 text-muted"
              style:left="{pct(at)}%">{formatMonthDay(at, text().locale)}</span
            >
          {/each}
        </div>
      </div>

      {#each lanes as lane (lane.key)}
        <div class="grid grid-cols-[7.5rem_1fr] border-b border-line">
          {@render laneName(lane.label)}
          <ul class="relative" style:height={laneHeight(lane.rows.map((row) => row.row))}>
            {#each lane.rows as row (row.key)}
              <li>
                <LayerLink
                  href={row.href}
                  title={row.title}
                  class="chamfer press absolute flex h-8 items-center overflow-clip bg-brand px-2 text-xs font-bold whitespace-nowrap text-brand-fg hover:bg-hero"
                  style="top: {rowTop(row.row)}; left: {pct(row.start)}%; width: max(2.5rem, {pct(
                    row.end
                  ) - pct(row.start)}%)"
                  ><span class="sticky left-32 truncate">{row.label}</span></LayerLink
                >
              </li>
            {:else}
              <li class="px-2 py-3 text-xs text-muted">—</li>
            {/each}
          </ul>
        </div>
      {/each}

      <div class="grid grid-cols-[7.5rem_1fr] border-b border-line">
        {@render laneName(text().t("now.timeline.lives"))}
        <ul class="relative" style:height={laneHeight(liveRows)}>
          {#each lives as live, index (live.id)}
            <li
              class="absolute -translate-x-1/2"
              style:left="{pct(live.showAt ?? from)}%"
              style:top={rowTop(liveRows[index])}
            >
              <LayerLink
                href={`/live/${data.region}/${live.id}`}
                title={`${live.name} · ${formatDateTime(live.showAt, text().locale)}`}
                class="chamfer press flex h-8 items-center bg-surf px-2 font-mono text-xs font-bold ring-1 ring-line2 ring-inset hover:text-hi"
                >{formatTime(live.showAt, text().locale)}</LayerLink
              >
            </li>
          {/each}
        </ul>
      </div>

      <div class="grid grid-cols-[7.5rem_1fr]">
        {@render laneName(text().t("now.timeline.birthdays"))}
        <ul class="relative" style:height={laneHeight(birthdayRows)}>
          {#each birthdays as birthday, index (birthday.at)}
            {@const names = birthday.characterIds.map((id) => characterName(text(), id))}
            <li
              class="absolute flex h-8 w-max -translate-x-1/2 items-center gap-2 border border-line bg-surf px-2 text-xs font-bold"
              style:left="{pct(birthday.at)}%"
              style:top={rowTop(birthdayRows[index])}
              title={text().f("now.upcoming.birthday", { name: names.join(", ") })}
            >
              {#each birthday.characterIds as id, place (id)}
                <span class="flex items-center gap-1.5">
                  <CharAvatar {id} size={20} alt={names.length > 1 ? names[place] : ""} />
                  <!-- Side by side the given names tell them apart (DESIGN.md › Characters). -->
                  <span aria-hidden={names.length > 1 ? "true" : undefined}
                    >{names.length > 1 ? characterShortName(text(), id) : names[place]}</span
                  >
                </span>
              {/each}
            </li>
          {/each}
        </ul>
      </div>

      {#if nowPct !== null}
        <div class="pointer-events-none absolute inset-y-0 right-0 left-30" aria-hidden="true">
          <span class="absolute inset-y-0 w-0.5 bg-now" style:left="{nowPct}%"></span>
          <span
            class="absolute bottom-1 ml-1 font-mono text-[11px] font-black text-now"
            style:left="{nowPct}%">{text().t("now.timeline.now")}</span
          >
        </div>
      {/if}
    </div>
  </div>
</Section>
