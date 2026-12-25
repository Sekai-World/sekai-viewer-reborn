<script lang="ts">
  import {
    PUBLIC_ADSENSE_CLIENT,
    PUBLIC_ADSENSE_SLOT_DETAIL,
    PUBLIC_ADSENSE_SLOT_HOME
  } from "$app/env/public";
  import { resolve } from "$app/paths";
  import { account } from "#classic/account/account.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { observeAd } from "./inline-ad.js";

  const slots = {
    home: PUBLIC_ADSENSE_SLOT_HOME,
    detail: PUBLIC_ADSENSE_SLOT_DETAIL
  };
  let { placement, pageKey }: { placement: keyof typeof slots; pageKey: string } = $props();
  const client = PUBLIC_ADSENSE_CLIENT?.trim() ?? "";
  const slot = $derived(slots[placement]?.trim() ?? "");
  const configured = $derived(/^ca-pub-\d{10,20}$/.test(client) && /^\d{6,12}$/.test(slot));
  const text = getClassicText();
  const t = $derived(text.t);
</script>

{#if configured && account.adsAllowed}
  {#key `${placement}:${pageKey}`}
    <aside class="mx-auto mt-4 mb-2 w-full max-w-[728px]" aria-label={t("advertisement")}>
      <div class="cv-caption cv-text-secondary mb-2 flex items-center justify-between">
        <span>{t("advertisement")}</span>
        {#if account.enabled}
          <a class="cv-link cv-link--primary" href={resolve("/(classic)/support")}>
            {t("removeAds")}
          </a>
        {/if}
      </div>
      <ins
        class="adsbygoogle block h-[50px] w-full md:h-[90px]"
        data-ad-client={client}
        data-ad-slot={slot}
        {@attach observeAd}
      ></ins>
    </aside>
  {/key}
{/if}
