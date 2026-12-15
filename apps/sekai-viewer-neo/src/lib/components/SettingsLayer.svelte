<script lang="ts">
  import keyboardIcon from "@iconify-icons/mdi/keyboard-outline";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import Icon from "./Icon.svelte";
  import Segmented from "./Segmented.svelte";
  import Switch from "./Switch.svelte";
  import ThemePicker from "./ThemePicker.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { switchUiLocale, uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
  import { supportedUiLocales, uiLocaleNameByCode } from "#lib/i18n/config.js";
  import { openLayer } from "#lib/layers/controller.svelte.js";
  import { accentChoices, regions, themeModes } from "#lib/prefs/prefs.js";
  import { fxSwitches, introModes, motionLevels, pageModes, speeds } from "#lib/motion/fx.js";
  import { accentColors, colorDistance, type Accent } from "#lib/theme/palette.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  const text = useText();
  const t = (key: string): string => text().t(key);

  // An accent this close to the theme color would not stand out from it.
  const closeToTheme = (accent: Accent): boolean =>
    colorDistance(accentColors[accent], prefs.seed) < 0.12;
  const speedLabels = { slow: "0.75×", normal: "1×", fast: "1.5×" } as const;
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
      <div class="bg-surf p-3">
        <ThemePicker />
      </div>
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="flex flex-col gap-0.5">
          <span class="text-sm font-bold">{t("settings.accent")}</span>
          <span class="text-xs text-muted">{t("settings.accentHint")}</span>
        </span>
        <div role="radiogroup" aria-label={t("settings.accent")} class="flex flex-wrap gap-2">
          {#each accentChoices as accent (accent)}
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
              <span
                class="size-3.5 rounded-full"
                style:background={accentColors[accent === "auto" ? prefs.accent : accent]}
              ></span>
              {t(`settings.accent.${accent}`)}
              {#if accent === "auto"}
                <span class="text-xs font-normal text-muted">
                  · {t(`settings.accent.${prefs.accent}`)}
                </span>
              {:else if closeToTheme(accent)}
                <span class="text-xs font-normal text-muted">· {t("settings.accentClose")}</span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </section>

  <section class="flex flex-col gap-2" aria-labelledby="settings-motion">
    <h3 id="settings-motion" class="tick-heading text-[15px] font-black">
      {t("settings.motion")}
    </h3>
    <div class="flex flex-col gap-px border border-line bg-line">
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="text-sm font-bold">{t("settings.motion.level")}</span>
        <Segmented
          label={t("settings.motion.level")}
          options={motionLevels.map((level) => ({
            value: level,
            label: t(`settings.motion.${level}`)
          }))}
          value={prefs.level}
          onchange={(value) => prefs.setLevel(value)}
        />
        <span class="text-xs text-muted">{t(`settings.motion.hint.${prefs.level}`)}</span>
        {#if prefs.current.motion === "auto"}
          <span class="text-xs text-muted">{t("settings.motion.followingDevice")}</span>
        {:else}
          <button
            type="button"
            class="self-start text-xs font-bold text-hi underline underline-offset-2"
            onclick={() => prefs.setLevel("auto")}>{t("settings.motion.followDevice")}</button
          >
        {/if}
      </div>
      <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
        <span class="text-sm font-bold">{t("settings.speed")}</span>
        <Segmented
          label={t("settings.speed")}
          mono
          options={speeds.map((speed) => ({ value: speed, label: speedLabels[speed] }))}
          value={prefs.current.speed}
          onchange={(value) => prefs.set("speed", value)}
        />
      </div>
      {#if prefs.level === "custom"}
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.fx.intro")}</span>
          <Segmented
            label={t("settings.fx.intro")}
            options={introModes.map((mode) => ({
              value: mode,
              label: t(`settings.fx.intro.${mode}`)
            }))}
            value={prefs.current.customFx.intro}
            onchange={(value) => prefs.setFx("intro", value)}
          />
        </div>
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.fx.page")}</span>
          <Segmented
            label={t("settings.fx.page")}
            options={pageModes.map((mode) => ({
              value: mode,
              label: t(`settings.fx.page.${mode}`)
            }))}
            value={prefs.current.customFx.page}
            onchange={(value) => prefs.setFx("page", value)}
          />
        </div>
        {#each fxSwitches as name (name)}
          <Switch
            label={t(`settings.fx.${name}`)}
            hint={t(`settings.fx.${name}.hint`)}
            checked={prefs.current.customFx[name]}
            onchange={(checked) => prefs.setFx(name, checked)}
          />
        {/each}
      {/if}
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
    <div class="border border-line">
      <Switch
        label={t("settings.shortcuts")}
        hint={t("settings.shortcuts.hint")}
        checked={prefs.current.shortcuts}
        onchange={(checked) => prefs.set("shortcuts", checked)}
      />
    </div>
  </section>
</div>
