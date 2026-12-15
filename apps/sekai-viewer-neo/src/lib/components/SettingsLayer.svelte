<script lang="ts">
  import keyboardIcon from "@iconify-icons/mdi/keyboard-outline";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import Icon from "./Icon.svelte";
  import Segmented from "./Segmented.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { switchUiLocale, uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
  import { supportedUiLocales, uiLocaleNameByCode } from "#lib/i18n/config.js";
  import { openLayer } from "#lib/layers/controller.svelte.js";
  import { accents, motionModes, regions, themeModes } from "#lib/prefs/prefs.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  const text = useText();
  const t = (key: string): string => text().t(key);

  const accentColors = { rose: "#e6005a", coral: "#ff4d3d", amber: "#ffb224" } as const;
</script>

<div
  data-reveal
  class="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-4 pb-10 lg:px-7 lg:pt-6"
>
  <section class="flex flex-col gap-2" aria-labelledby="settings-region">
    <h3 id="settings-region" class="tick-heading text-[15px] font-black">
      {t("settings.regionAndLanguage")}
    </h3>
    <div class="flex flex-col gap-px border border-line bg-line">
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="text-sm font-bold">{t("settings.server")}</span>
        <Segmented
          label={t("settings.server")}
          mono
          options={regions.map((region) => ({ value: region, label: region.toUpperCase() }))}
          value={prefs.current.region}
          onchange={(value) => prefs.set("region", value)}
        />
      </div>
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="text-sm font-bold">{t("shared.settings.interfaceLanguage")}</span>
        <Segmented
          label={t("shared.settings.interfaceLanguage")}
          options={supportedUiLocales.map((locale) => ({
            value: locale,
            label: uiLocaleNameByCode[locale],
            lang: locale
          }))}
          value={uiLocaleState.current}
          onchange={(value) => void switchUiLocale(value)}
        />
      </div>
    </div>
  </section>

  <section class="flex flex-col gap-2" aria-labelledby="settings-look">
    <h3 id="settings-look" class="tick-heading text-[15px] font-black">
      {t("settings.appearance")}
    </h3>
    <div class="flex flex-col gap-px border border-line bg-line">
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="text-sm font-bold">{t("shared.theme.mode")}</span>
        <Segmented
          label={t("shared.theme.mode")}
          options={themeModes.map((mode) => ({ value: mode, label: t(`shared.theme.${mode}`) }))}
          value={prefs.current.themeMode}
          onchange={(value) => prefs.set("themeMode", value)}
        />
      </div>
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="flex flex-col gap-0.5">
          <span class="text-sm font-bold">{t("settings.accent")}</span>
          <span class="text-xs text-muted">{t("settings.accentHint")}</span>
        </span>
        <div role="radiogroup" aria-label={t("settings.accent")} class="flex gap-2">
          {#each accents as accent (accent)}
            <button
              type="button"
              role="radio"
              aria-checked={prefs.current.accent === accent}
              class={[
                "press flex min-h-10 items-center gap-2 border px-3 text-[13px] font-bold",
                prefs.current.accent === accent ? "border-fg" : "border-line2"
              ]}
              use:hit
              onclick={() => prefs.set("accent", accent)}
            >
              <span class="size-3.5 rounded-full" style:background={accentColors[accent]}></span>
              {t(`settings.accent.${accent}`)}
            </button>
          {/each}
        </div>
      </div>
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="flex flex-col gap-0.5">
          <span class="text-sm font-bold">{t("settings.motion")}</span>
          <span class="text-xs text-muted">{t("settings.motionHint")}</span>
        </span>
        <Segmented
          label={t("settings.motion")}
          options={motionModes.map((mode) => ({
            value: mode,
            label: t(`settings.motion.${mode}`)
          }))}
          value={prefs.current.motion}
          onchange={(value) => prefs.set("motion", value)}
        />
      </div>
    </div>
  </section>

  <section class="hidden flex-col gap-2 lg:flex" aria-labelledby="settings-keys">
    <h3 id="settings-keys" class="tick-heading text-[15px] font-black">{t("settings.keyboard")}</h3>
    <button
      type="button"
      class="press flex min-h-14 items-center gap-3 border border-line bg-surf px-3 text-left hover:border-hi"
      use:hit
      onclick={() => openLayer("shortcuts")}
    >
      <Icon icon={keyboardIcon} class="text-hi" />
      <span class="flex-1 text-sm font-bold">{t("shortcuts.title")}</span>
      <kbd class="border border-line2 px-1.5 font-mono text-xs text-muted">?</kbd>
      <Icon icon={chevronRight} class="text-muted" />
    </button>
  </section>
</div>
