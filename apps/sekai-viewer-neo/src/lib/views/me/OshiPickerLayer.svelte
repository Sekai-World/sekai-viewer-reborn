<script lang="ts">
  // Me › My oshi › Add: the 26 characters by unit; a tap adds a character to the oshi or takes it
  // out, saved on this device at once. The visitor stays on Me.
  import { characterName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";

  const text = useText();
  const chosen = $derived(local.data.oshi.map((id) => characterName(text(), id)).join(" · "));
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">
  <p class="text-sm text-muted">{text().t("me.oshi.pickHint")}</p>
  <CharacterPicker
    selected={local.data.oshi}
    ontoggle={local.toggleOshi}
    size={52}
    label={text().t("me.oshi.title")}
  />
  <p class="min-h-5 text-sm font-bold" role="status">
    {local.data.oshi.length > 0 ? chosen : text().t("me.oshi.none")}
  </p>
  <button
    type="button"
    class="chamfer press min-h-11 self-start bg-brand px-5 text-sm font-black text-brand-fg"
    use:hit
    onclick={closeTopLayer}>{text().t("me.oshi.done")}</button
  >
</div>
