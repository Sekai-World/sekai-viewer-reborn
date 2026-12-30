<script lang="ts">
  import { Switch } from "@platform/ui-classic";
  import { regions } from "@platform/sekai-domain";
  import { reminderKinds } from "@platform/sekai-domain/push/subscription";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { characters, reminders as push } from "./state.svelte.js";
  const text = getClassicText();
  const t = $derived(text.t);
  const prefs = $derived(push.choices);
  const busy = $derived(push.status === "saving");
  function toggle<T>(items: T[], value: T) {
    return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
  }
</script>

{#if push.enabled}
  <fieldset class="cv-form-control my-4" id="reminders">
    <legend class="cv-form-label">{t("push.title")}</legend>
    {#if !push.supported}<p>{t("push.unsupported")}</p>
    {:else}
      <p class="cv-body2 cv-text-secondary my-2">{t("push.privacy")}</p>
      <fieldset class="my-2">
        <legend class="cv-subtitle2">{t("push.servers")}</legend>
        <div class="flex flex-wrap gap-3">
          {#each regions as region (region)}
            <label
              ><input
                type="checkbox"
                checked={prefs.regions.includes(region)}
                disabled={busy || (prefs.regions.length === 1 && prefs.regions.includes(region))}
                onchange={() => push.save({ ...prefs, regions: toggle(prefs.regions, region) })}
              />
              {region.toUpperCase()}</label
            >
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
        <fieldset class="my-2">
          <legend class="cv-subtitle2">{t("push.favorites")}</legend>
          {#if !prefs.oshi.length}<p>{t("push.choose")}</p>{/if}
          <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
            {#each characters as id (id)}
              <label
                ><input
                  type="checkbox"
                  checked={prefs.oshi.includes(id)}
                  disabled={busy}
                  onchange={() => push.save({ ...prefs, oshi: toggle(prefs.oshi, id) })}
                />
                {t(`push.character.${id}`)}</label
              >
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
  </fieldset>
{/if}
