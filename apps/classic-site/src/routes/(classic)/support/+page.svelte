<!-- Patreon is always shown, with the home shortcut's link when none is configured; Ko-fi only
     when configured. Only approved donation hosts are shown. -->
<script lang="ts">
  import "#classic/icons/routes/support.js";
  import {
    PUBLIC_AFDIAN_URL,
    PUBLIC_KOFI_URL,
    PUBLIC_PATREON_URL,
    PUBLIC_ADSENSE_CLIENT,
    PUBLIC_ADSENSE_SLOT_HOME,
    PUBLIC_ADSENSE_SLOT_DETAIL
  } from "$app/env/public";
  import { resolve } from "$app/paths";
  import { onMount } from "svelte";
  import { donationLinks, patreonUrl } from "@platform/sekai-domain/account/support-links";
  import { account } from "#classic/account/account.svelte.js";
  import SpecialThanks from "#classic/components/support/SpecialThanks.svelte";
  import { withBase } from "#classic/paths.js";
  import Icon from "@iconify/svelte";
  import { createPageTitle } from "#content/lib/page-title.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
  const t = $derived(text.t);

  const patreon = patreonUrl(PUBLIC_PATREON_URL) ?? "https://www.patreon.com/bePatron?u=6503151";
  let chinaFirst = $state(false);
  const links = $derived(donationLinks(patreon, PUBLIC_KOFI_URL, PUBLIC_AFDIAN_URL, chinaFirst));
  const ads =
    PUBLIC_ADSENSE_CLIENT?.trim() &&
    (PUBLIC_ADSENSE_SLOT_HOME?.trim() || PUBLIC_ADSENSE_SLOT_DETAIL?.trim());
  onMount(() => {
    if (!links.some((link) => link.site === "afdian")) return;
    const controller = new AbortController();
    void fetch(withBase("/api/visitor/country"), { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { country?: unknown } | null) => {
        chinaFirst = body?.country === "CN";
      })
      .catch(() => {});
    return () => controller.abort();
  });
</script>

<svelte:head>
  <title>{createPageTitle(t("supportPage.title"))}</title>
</svelte:head>

{#snippet externalLink(href: string, label: string)}
  <a
    class="cv-link cv-link--primary cv-body1 inline-flex items-center gap-1 break-all"
    {href}
    target="_blank"
    rel="noopener noreferrer"
  >
    {label}<Icon icon="mdi:open-in-new" class="size-[1em] shrink-0" aria-hidden="true" /><span
      class="sr-only">({t("shared.shell.opensInNewWindow")})</span
    >
  </a>
{/snippet}

{#snippet sectionHeading(id: string, label: string, icon: string)}
  <h2 {id} class="cv-page-header cv-subtitle1 cv-bold inline-flex items-center gap-1">
    {label}
    <Icon {icon} class="size-[1em]" aria-hidden="true" />
  </h2>
{/snippet}

<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
  <h1 class="cv-page-header">{t("supportPage.title")}</h1>
  {#if account.enabled}
    <a
      class="cv-button cv-button--contained cv-button--primary min-h-11"
      href={`${resolve("/(classic)/user")}#my-support`}>{t("support.mine")}</a
    >
  {/if}
</div>
<p class="cv-body1 mb-4">{t("supportPage.description")}</p>

<div class="mb-6 grid gap-4 md:grid-cols-2">
  <div class="flex flex-col gap-4">
    {#each links as { site, href } (site)}
      <section aria-labelledby={`support-${site}`}>
        {#if site === "Patreon"}
          {@render sectionHeading(`support-${site}`, site, "mdi:patreon")}
          <p class="cv-body1">{t("supportPage.patreonDescription")}</p>
          {@render externalLink(href, t("supportPage.becomePatron"))}
        {:else if site === "Ko-fi"}
          {@render sectionHeading(`support-${site}`, site, "mdi:coffee")}
          <p class="cv-body1">{t("supportPage.kofiDescription")}</p>
          {@render externalLink(href, t("supportPage.kofiLink"))}
        {:else}
          <h2 id="support-afdian" class="cv-page-header cv-subtitle1 cv-bold">
            {t("support.afdian")}
          </h2>
          {@render externalLink(href, t("support.afdianLink"))}
        {/if}
      </section>
    {/each}
  </div>

  <section class="cv-paper cv-elevation-1 p-4">
    <h2 class="cv-page-header cv-subtitle1 cv-bold">{t("support.perks")}</h2>
    <ul class="cv-body1 list-disc ps-6">
      {#if ads}<li>{t("support.perk.adFreeFrom")}</li>{/if}
      <li>{t("support.perk.badge")}</li>
      <li>
        <a class="cv-link cv-link--primary" href={resolve("/(classic)/vote")}
          >{t("support.perk.vote")}</a
        >
      </li>
      <li>{t("support.perk.name")}</li>
      <li>{t("support.perk.top")}</li>
    </ul>
  </section>
</div>
<SpecialThanks full />
{#if account.enabled || ads}
  <details class="cv-body2 mb-4">
    <summary class="cv-bold cursor-pointer py-2">{t("support.privacy")}</summary>
    {#if account.enabled}<p>{t("support.privacy.account")}</p>{/if}
    {#if ads}
      <p>{t("support.privacy.ads")}</p>
      {@render externalLink(
        "https://policies.google.com/technologies/ads",
        t("support.privacy.google")
      )}
    {/if}
  </details>
{/if}

<div class="cv-divider my-5"></div>
<div class="grid gap-5 md:grid-cols-3">
  <section class="min-w-0" aria-labelledby="support-translation">
    {@render sectionHeading(
      "support-translation",
      t("supportPage.translationTitle"),
      "mdi:translate"
    )}
    <p class="cv-body1">{t("supportPage.translationDescription")}</p>
    {@render externalLink(
      "https://github.com/Sekai-World/sekai-i18n-reborn",
      "Sekai-World/sekai-i18n-reborn"
    )}
  </section>

  <section class="min-w-0" aria-labelledby="support-development">
    {@render sectionHeading("support-development", t("supportPage.developmentTitle"), "mdi:github")}
    <p class="cv-body1">{t("supportPage.developmentDescription")}</p>
    {@render externalLink(
      "https://github.com/Sekai-World/sekai-viewer-reborn",
      "Sekai-World/sekai-viewer-reborn"
    )}
  </section>

  <section class="min-w-0" aria-labelledby="support-follow">
    {@render sectionHeading("support-follow", t("support.followX"), "mdi:twitter")}
    <p class="cv-body1">{t("support.followXDescription")}</p>
    {@render externalLink("https://twitter.com/SekaiViewer", "@SekaiViewer")}
  </section>
</div>
