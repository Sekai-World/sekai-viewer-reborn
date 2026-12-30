<script lang="ts">
  import { resolve } from "$app/paths";
  import { account } from "#classic/account/account.svelte.js";
  import { supporter } from "#classic/account/supporter.svelte.js";
  import MySupport from "#classic/components/account/MySupport.svelte";
  import SignIn from "#classic/components/account/SignIn.svelte";
  import SupporterBadge from "#classic/components/support/SupporterBadge.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#content/lib/page-title.js";

  const text = getClassicText();
  const t = $derived(text.t);
</script>

<svelte:head><title>{createPageTitle(t("shared.shell.user"))}</title></svelte:head>

<h1 class="cv-page-header">{t("shared.shell.user")}</h1>
{#if account.enabled}
  <div class="cv-paper cv-elevation-1 my-4 flex max-w-2xl flex-wrap items-center gap-2 p-4">
    {#if account.profile}
      <strong class="mr-auto inline-flex min-w-0 items-center gap-1.5">
        <bdi class="wrap-anywhere">{account.profile.name}</bdi>
        {#if supporter.level}<SupporterBadge level={supporter.level} />{/if}
      </strong>
      <button
        type="button"
        class="cv-button cv-button--primary min-h-11"
        onclick={account.openPasskeys}>{t("account.passkeys")}</button
      >
      <button type="button" class="cv-button min-h-11" onclick={account.signOut}
        >{t("account.signOut")}</button
      >
    {:else}
      <SignIn />
    {/if}
  </div>
  <MySupport />
{:else}
  <a class="cv-button cv-button--primary mt-4" href={resolve("/(classic)/support")}
    >{t("supportPage.title")}</a
  >
{/if}
