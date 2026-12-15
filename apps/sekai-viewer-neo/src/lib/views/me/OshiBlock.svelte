<script lang="ts">
  // Me › My oshi (spec II.5): avatars on phones; on desktops a band with each oshi's newest card
  // and birthday, and the backup buttons (D4).
  import { daysUntil, regionTimeZones, type MonthDay, type Region } from "@platform/sekai-domain";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { exportBackup } from "#lib/local/backup.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import LayerLink from "../LayerLink.svelte";
  import { latestCardOf, type MeCard } from "./me-data.js";

  let {
    region,
    birthdays,
    cards
  }: {
    region: Region;
    birthdays: Readonly<Record<number, MonthDay>>;
    cards: readonly MeCard[] | null;
  } = $props();

  const text = useText();
  const now = Date.now();
  let exported = $state<string | null>(null);

  const birthdayLabel = (id: number): string | null => {
    const birthday = birthdays[id];
    if (!birthday) return null;
    const date = new Intl.DateTimeFormat(text().locale, {
      month: "numeric",
      day: "numeric",
      timeZone: "UTC"
    }).format(Date.UTC(2000, birthday.month - 1, birthday.day));
    const days = daysUntil(birthday, now, regionTimeZones[region]);
    return days === 0
      ? text().f("me.oshi.birthdayToday", { date })
      : text().f("me.oshi.birthdayIn", { date, days });
  };

  const onExport = (): void => {
    exported = exportBackup().name;
  };
</script>

<!-- Phones -->
<section class="flex flex-col gap-2 lg:hidden" aria-labelledby="me-oshi">
  <div class="flex min-h-8 items-center gap-2">
    <h2 id="me-oshi" class="tick-heading min-w-0 flex-1 truncate text-[15px] font-black">
      {text().t("me.oshi.title")}
    </h2>
    <span class="shrink-0 text-xs text-muted">{text().t("me.oshi.local")}</span>
  </div>
  <div class="flex flex-col gap-3 border border-line bg-surf p-3">
    <ul class="no-scrollbar flex gap-3 overflow-x-auto">
      {#each local.data.oshi as id (id)}
        <li>
          <a
            href={`/characters?c=${id}`}
            class="press flex w-16 flex-col items-center gap-1 hover:text-hi"
            use:hit
          >
            <CharAvatar {id} size={48} />
            <span class="w-full truncate text-center text-xs font-bold"
              >{characterName(text(), id)}</span
            >
          </a>
        </li>
      {/each}
      <li>
        <a
          href="/characters"
          class="press flex w-16 flex-col items-center gap-1 text-muted hover:text-hi"
          use:hit
        >
          <span
            class="flex size-12 items-center justify-center rounded-full border-2 border-dashed border-line2 text-xl"
            aria-hidden="true">+</span
          >
          <span class="text-xs font-bold">{text().t("me.oshi.add")}</span>
        </a>
      </li>
    </ul>
    <p class="text-xs text-muted">
      {local.data.oshi.length > 0 ? text().t("me.oshi.hint") : text().t("me.oshi.empty")}
    </p>
  </div>
</section>

<!-- Desktops -->
<section
  class="lanes hidden flex-wrap items-center gap-x-9 gap-y-5 bg-brand px-6 py-5 text-brand-fg lg:flex"
  aria-labelledby="me-oshi-band"
>
  <h2 id="me-oshi-band" class="text-[15px] font-black tracking-[0.2em] [writing-mode:vertical-rl]">
    {text().t("me.oshi.title")}
  </h2>
  {#each local.data.oshi as id (id)}
    {@const latest = cards ? latestCardOf(cards, id, now) : null}
    {@const birthday = birthdayLabel(id)}
    <div class="flex min-w-60 items-center gap-3">
      <a href={`/characters?c=${id}`} class="press shrink-0 rounded-full" use:hit>
        <CharAvatar {id} size={64} alt={characterName(text(), id)} class="ring-3 ring-brand-fg" />
      </a>
      <span class="flex min-w-0 flex-col gap-0.5">
        <span class="text-[17px] font-black">{characterName(text(), id)}</span>
        {#if latest}
          <LayerLink
            href={`/card/${region}/${latest.id}`}
            class="max-w-64 truncate text-xs opacity-90 hover:underline"
            >{text().f("me.oshi.latestCard", { name: latest.prefix })}</LayerLink
          >
        {/if}
        {#if birthday}<span class="font-mono text-[11px] opacity-85">{birthday}</span>{/if}
      </span>
    </div>
  {/each}
  <a href="/characters" class="press flex items-center gap-2.5 hover:underline" use:hit>
    <span
      class="flex size-16 items-center justify-center rounded-full border-2 border-dashed border-brand-fg/70 text-2xl"
      aria-hidden="true">+</span
    >
    <span class="text-[13px] font-bold">
      {local.data.oshi.length > 0
        ? text().t("me.oshi.addFromCharacter")
        : text().t("me.oshi.empty")}
    </span>
  </a>
  <div class="ml-auto flex flex-col items-end gap-2">
    <span class="font-mono text-[11px] opacity-90">{text().t("me.oshi.localAll")}</span>
    <div class="flex gap-1.5">
      <button
        type="button"
        class="chamfer press min-h-9 bg-brand-fg px-3.5 text-xs font-black text-brand"
        use:hit
        onclick={onExport}>{text().t("me.backup.export")}</button
      >
      <button
        type="button"
        class="chamfer press min-h-9 bg-brand-fg/20 px-3.5 text-xs font-bold"
        use:hit
        onclick={() => openLayer("import")}>{text().t("me.backup.import")}</button
      >
    </div>
    {#if exported}
      <span class="font-mono text-[11px] opacity-90" role="status"
        >{text().f("me.backup.saved", { file: exported })}</span
      >
    {/if}
  </div>
</section>
