<script lang="ts">
  import Section from "#lib/components/content/Section.svelte";
  // The week around today (desktop D1): lanes of events and gachas as long notes, virtual lives
  // and birthdays as short notes, and the accent NOW line as the judgment line (spec V).
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import { characterName, characterShortName } from "#lib/content-labels.js";
  import { formatDateTime, formatMonthDay, formatTime } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { NowData } from "#lib/server/loaders/now.js";
  import LayerLink from "../LayerLink.svelte";
  import { birthdayMarks, markRows } from "./week-timeline.js";

  let { data, now }: { data: NowData; now: number } = $props();
  const text = useText();

  const DAY_MS = 86_400_000;
  const from = $derived(data.window.from);
  const to = $derived(data.window.to);
  const span = $derived(to - from);
  const pct = (at: number): number => ((Math.min(Math.max(at, from), to) - from) / span) * 100;
  const days = $derived.by(() => {
    const start = new Date(from);
    const midnight = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    const list: number[] = [];
    for (let at = midnight + DAY_MS; at < to; at += DAY_MS) list.push(at);
    return list;
  });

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
    data.windowGachas.slice(0, 4).map((gacha) => ({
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
  const lives = $derived(data.lives.filter((live) => live.showAt !== null));
  const birthdays = $derived(
    birthdayMarks(data.birthdays.filter((birthday) => birthday.at >= from && birthday.at < to))
  );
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
  const nowPct = $derived(now > from && now < to ? pct(now) : null);

  const lanes = $derived([
    { key: "events", label: text().t("now.timeline.events"), rows: events },
    { key: "gachas", label: text().t("now.timeline.gachas"), rows: gachas }
  ]);
</script>

<Section
  title={text().t("now.timeline.title")}
  meta={`${formatMonthDay(from, text().locale)} — ${formatMonthDay(to, text().locale)}`}
>
  <div class="relative border border-line bg-surf">
    <div class="grid grid-cols-[7.5rem_1fr] border-b border-line">
      <span></span>
      <div class="relative h-7 overflow-hidden">
        {#each days as day (day)}
          <span
            class="absolute top-0 h-full border-l border-line pl-1 font-mono text-[11px]/7 text-muted"
            style:left="{pct(day)}%">{formatMonthDay(day, text().locale)}</span
          >
        {/each}
      </div>
    </div>

    {#each lanes as lane (lane.key)}
      <div class="grid grid-cols-[7.5rem_1fr] border-b border-line">
        <span class="px-3 py-2 text-xs font-bold text-muted">{lane.label}</span>
        <ul class="relative flex min-h-11 flex-col gap-1 py-1.5">
          {#each lane.rows as row (row.key)}
            <li class="relative h-8">
              <LayerLink
                href={row.href}
                title={row.title}
                class="chamfer press absolute inset-y-0 flex items-center overflow-hidden bg-brand px-2 text-xs font-bold whitespace-nowrap text-brand-fg hover:bg-hero"
                style="left: {pct(row.start)}%; width: max(2.5rem, {pct(row.end) -
                  pct(row.start)}%)"><span class="truncate">{row.label}</span></LayerLink
              >
            </li>
          {:else}
            <li class="px-2 text-xs text-muted">—</li>
          {/each}
        </ul>
      </div>
    {/each}

    <div class="grid grid-cols-[7.5rem_1fr] border-b border-line">
      <span class="px-3 py-2 text-xs font-bold text-muted">{text().t("now.timeline.lives")}</span>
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
      <span class="px-3 py-2 text-xs font-bold text-muted"
        >{text().t("now.timeline.birthdays")}</span
      >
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
</Section>
