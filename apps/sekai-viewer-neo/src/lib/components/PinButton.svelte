<script lang="ts">
  import pin from "@iconify-icons/mdi/pin";
  import pinOutline from "@iconify-icons/mdi/pin-outline";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { matchingPin } from "#lib/prefs/layout.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import Icon from "./Icon.svelte";
  import Button from "./content/Button.svelte";

  let { destination }: { destination: string } = $props();
  const text = useText();
  const pinned = $derived(
    matchingPin(prefs.current.layout.sidebar, destination) ??
      matchingPin(prefs.current.layout.dock, destination)
  );
  const label = $derived(text().t(pinned ? "layout.pinManage" : "layout.pinNav"));
</script>

<Button
  size="sm"
  class="size-11"
  variant={pinned ? "primary" : "secondary"}
  aria-label={label}
  aria-haspopup="dialog"
  title={label}
  onclick={() => openLayer("pin")}><Icon icon={pinned ? pin : pinOutline} /></Button
>
