<script lang="ts">
  import { account } from "#classic/account/account.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  const text = getClassicText();
</script>

{#if account.enabled && !account.profile}
  <button
    type="button"
    class="cv-button cv-button--contained cv-button--primary min-h-11"
    onclick={() => account.signIn()}>{text.t("account.signIn")}</button
  >
  {#if account.signInFailed}<p role="alert">{text.t("account.signInFailed")}</p>{/if}
{/if}
