<script lang="ts">
  import { fade } from "svelte/transition";
  import { MediaQuery } from "svelte/reactivity";
  import { useText } from "#lib/i18n/context.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import SettingsLayer from "#lib/components/SettingsLayer.svelte";
  import ShortcutsLayer from "#lib/components/ShortcutsLayer.svelte";
  import ImportLayer from "#lib/views/me/ImportLayer.svelte";
  import OshiPickerLayer from "#lib/views/me/OshiPickerLayer.svelte";
  import ContentLayer from "./ContentLayer.svelte";
  import LayerFrame from "./LayerFrame.svelte";
  import { closeLayersTo, closeTopLayer } from "./controller.js";
  import { layerRegistry, type LayerEntry } from "./layers.js";

  let { stack, pageLabel }: { stack: readonly LayerEntry[]; pageLabel: string } = $props();

  const text = useText();
  const desktopQuery = new MediaQuery("min-width: 64rem", true);
  const desktop = $derived(desktopQuery.current);
  const reduced = $derived(prefs.reducedMotion || !prefs.fx.layers);

  // Which content layers are still loading their data, by entry key.
  const loadingByKey = $state<Record<string, boolean>>({});

  const titleOf = (entry: LayerEntry): string => text().t(layerRegistry[entry.id].titleKey);
  const crumbsFor = (index: number) => [
    { label: pageLabel, depth: 0 },
    ...stack.slice(0, index).map((entry, depth) => ({ label: titleOf(entry), depth: depth + 1 }))
  ];

  // A scrim dims everything under the top layer when it is a sheet or on a phone; a desktop
  // full layer sits in the content area and leaves the header and the navigation in view. The
  // scrim sits between the top layer and the ones below (layers take odd z-indexes).
  const scrim = $derived(
    stack.length > 0 &&
      (!desktop || stack.some((entry) => layerRegistry[entry.id].presentation === "sheet"))
  );

  const onkeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || stack.length === 0 || event.isComposing) return;
    event.preventDefault();
    closeTopLayer();
  };

  // The page under the layers keeps its scroll position and does not scroll.
  $effect(() => {
    if (stack.length === 0) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
    };
  });
</script>

<svelte:window {onkeydown} />

{#if scrim}
  <div
    class="fixed inset-0 bg-scrim"
    style:z-index={40 + 2 * (stack.length - 1)}
    aria-hidden="true"
    onclick={closeTopLayer}
    transition:fade={{ duration: reduced ? 0 : 200 * prefs.scale }}
  ></div>
{/if}

{#each stack as entry, index (entry.key)}
  {@const meta = layerRegistry[entry.id]}
  <LayerFrame
    presentation={meta.presentation}
    title={titleOf(entry)}
    crumbs={crumbsFor(index)}
    depth={index}
    top={index === stack.length - 1}
    {desktop}
    {reduced}
    scale={prefs.scale}
    onclose={() => closeLayersTo(index)}
    oncrumb={closeLayersTo}
    loading={entry.href !== undefined && (loadingByKey[entry.key] ?? true)}
  >
    {#if entry.href !== undefined}
      <ContentLayer {entry} onloading={(loading) => (loadingByKey[entry.key] = loading)} />
    {:else if entry.id === "settings"}
      <SettingsLayer />
    {:else if entry.id === "shortcuts"}
      <ShortcutsLayer />
    {:else if entry.id === "import"}
      <ImportLayer />
    {:else if entry.id === "oshi"}
      <OshiPickerLayer />
    {/if}
  </LayerFrame>
{/each}
