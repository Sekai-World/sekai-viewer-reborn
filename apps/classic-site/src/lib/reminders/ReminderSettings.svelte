<script lang="ts">
  import SettingsPanel from "#classic/components/settings/SettingsPanel.svelte";
  import { Switch } from "@platform/ui-classic";
  import FilterChip from "#classic/components/classic/FilterChip.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import { regions } from "@platform/sekai-domain";
  import { reminderKinds } from "@platform/sekai-domain/push/subscription";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { characters, reminders as push } from "./state.svelte.js";
  const text = getClassicText();
  const t = $derived(text.t);
  const prefs = $derived(push.choices);
  const count = $derived(Object.values(prefs.switches).filter(Boolean).length);
  const summary = $derived(
    !push.supported
      ? t("push.unavailable")
      : !count
        ? t("settings.disabled")
        : prefs.switches.birthday || prefs.switches.oshiCard
          ? text.tf("push.summary", { count, favorites: prefs.oshi.length })
          : text.tf("settings.enabledCount", { count })
  );
  const busy = $derived(push.status === "saving");
  function toggle<T>(items: T[], value: T) {
    return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
  }
</script>

{#if push.enabled}
  <SettingsPanel id="reminders" title={t("push.title")} {summary}>
    <div class="cv-form-control my-4 w-full">
      {#if !push.supported}<p>{t("push.unsupported")}</p>
      {:else}
        <p class="cv-body2 cv-text-secondary my-2">{t("push.privacy")}</p>
        <fieldset class="my-2">
          <legend class="cv-subtitle2">{t("push.servers")}</legend>
          <div class="servers mt-2 flex flex-wrap gap-2">
            {#each regions as region (region)}
              {@const selected = prefs.regions.includes(region)}
              <FilterChip
                {selected}
                disabled={busy || (selected && prefs.regions.length === 1)}
                onclick={() => push.save({ ...prefs, regions: toggle(prefs.regions, region) })}
              >
                {#if selected}<span aria-hidden="true" class="mr-1">✓</span>{/if}
                {region.toUpperCase()}
              </FilterChip>
            {/each}
          </div>
        </fieldset>
        {#key prefs}
          {#each reminderKinds as kind (kind)}
            <Switch
              label={t(`push.${kind}`)}
              disabled={busy}
              checked={prefs.switches[kind]}
              onchange={(on) => void push.toggle(kind, on)}
            />
          {/each}
        {/key}
        <p class="cv-caption cv-text-secondary">{t("push.hint")}</p>
        {#if prefs.switches.birthday || prefs.switches.oshiCard}
          <fieldset class="my-2 min-w-0">
            <legend class="cv-subtitle2">{t("push.favorites")}</legend>
            {#if !prefs.oshi.length}<p>{t("push.choose")}</p>{/if}
            <div class="mt-2 grid grid-cols-4 gap-y-2 sm:grid-cols-6 lg:grid-cols-8">
              {#each characters as id (id)}
                {@const selected = prefs.oshi.includes(id)}
                {@const src = characterIconURL(id)}
                {@const name = t(`push.character.${id}`)}
                <button
                  type="button"
                  class="favorite flex min-w-0 flex-col items-center gap-1 rounded-lg p-1"
                  aria-pressed={selected}
                  disabled={busy}
                  onclick={() => push.save({ ...prefs, oshi: toggle(prefs.oshi, id) })}
                >
                  <span
                    class="portrait relative grid size-14 place-items-center rounded-full"
                    aria-hidden="true"
                  >
                    {#if src}<img
                        {src}
                        alt=""
                        class="size-full rounded-full object-contain"
                      />{:else}{name.slice(0, 1)}{/if}
                    {#if selected}<span
                        class="check absolute -right-1 bottom-0 grid size-5 place-items-center rounded-full"
                        >✓</span
                      >{/if}
                  </span>
                  <span class="cv-caption text-center wrap-anywhere">{name}</span>
                </button>
              {/each}
            </div>
          </fieldset>
        {/if}
        {#if push.status !== "idle"}<p role="status" class="cv-body2">
            {t(`push.${push.status}`)}
          </p>{/if}
        {#if push.retry && !busy}<button
            type="button"
            class="cv-button cv-button--primary self-start"
            onclick={() => push.retry && push.save(push.retry)}>{t("push.retry")}</button
          >{/if}
        {#if push.active}<button
            type="button"
            class="cv-button cv-button--primary self-start"
            disabled={busy}
            onclick={() => push.off()}>{t("push.off")}</button
          >{/if}
      {/if}
    </div>
  </SettingsPanel>
{/if}

<style>
  .servers :global(.cv-chip) {
    min-width: 3.5rem;
  }
  .servers :global(.cv-chip[aria-pressed="true"]:disabled) {
    opacity: 1;
  }
  .servers :global(.cv-chip:focus-visible),
  .favorite:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  .favorite:enabled {
    cursor: pointer;
  }
  .favorite:enabled:hover {
    background: var(--cv-action-hover);
  }
  .portrait {
    border: 2px solid transparent;
    padding: 2px;
  }
  .favorite[aria-pressed="true"] .portrait {
    border-color: var(--cv-primary);
  }
  .check {
    background: var(--cv-primary);
    color: var(--cv-primary-contrast);
    font-size: 0.875rem;
  }
</style>
