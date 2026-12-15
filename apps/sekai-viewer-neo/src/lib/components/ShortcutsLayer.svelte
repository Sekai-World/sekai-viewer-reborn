<script lang="ts">
  import Kbd from "./Kbd.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { shortcutList } from "#lib/keyboard/shortcuts.js";

  const text = useText();
</script>

<div class="flex flex-col gap-4 px-4 pt-4 pb-8">
  <p class="text-sm text-muted">{text().t("shortcuts.intro")}</p>
  <dl class="flex flex-col gap-px border border-line bg-line">
    {#each shortcutList as shortcut (shortcut.keys.join(" "))}
      <div class="flex min-h-11 items-center justify-between gap-3 bg-surf px-3">
        <dt class="text-sm">
          {shortcut.keys[0] === "g"
            ? text().f("shortcuts.goTo", { place: text().t(shortcut.labelKey) })
            : text().t(shortcut.labelKey)}
        </dt>
        <dd><Kbd keys={shortcut.keys} /></dd>
      </div>
    {/each}
  </dl>
  <p class="text-xs text-muted">{text().t("shortcuts.tabHint")}</p>
</div>
