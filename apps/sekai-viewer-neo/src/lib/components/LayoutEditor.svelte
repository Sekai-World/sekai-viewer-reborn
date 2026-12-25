<script lang="ts">
  import { tick } from "svelte";
  import arrowUp from "@iconify-icons/mdi/arrow-up";
  import arrowDown from "@iconify-icons/mdi/arrow-down";
  import drag from "@iconify-icons/mdi/drag-vertical";
  import minus from "@iconify-icons/mdi/minus";
  import plus from "@iconify-icons/mdi/plus";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import {
    areas,
    destination,
    navLabel,
    presets,
    optionsFor,
    presetItems,
    validItems,
    type LayoutArea
  } from "#lib/prefs/layout.js";
  import Icon from "./Icon.svelte";
  import Segmented from "./Segmented.svelte";
  import Button from "./content/Button.svelte";
  import RowList from "./content/RowList.svelte";
  import Section from "./content/Section.svelte";

  let { navigation = false }: { navigation?: boolean } = $props();
  const text = useText();
  const hintId = $props.id();
  function initialArea(): LayoutArea {
    const desktop = globalThis.matchMedia?.("(min-width: 64rem)").matches;
    if (navigation) return desktop ? "sidebar" : "dock";
    return desktop ? "desktop" : "mobile";
  }
  let area = $state<LayoutArea>(initialArea());
  const items = $derived(prefs.current.layout[area]);
  const options = $derived(optionsFor(area));
  const isNavigation = $derived(area === "sidebar" || area === "dock");
  const available = $derived.by(() => {
    const choices = isNavigation ? ["oshi"] : [];
    if (isNavigation) {
      for (const id of local.data.oshi) {
        const character = `character:${id}`;
        if (destination(character) && !choices.includes(character)) choices.push(character);
      }
    }
    for (const { id } of options) {
      if (!isNavigation || id !== "oshi") choices.push(id);
    }
    return choices.filter((id) => !items.includes(id));
  });
  const preset = $derived(
    presets.find((choice) => {
      const ids = presetItems(area, choice);
      return ids.length === items.length && ids.every((id, i) => items[i] === id);
    })
  );
  const hint = $derived(
    area === "sidebar"
      ? "layout.sidebarHint"
      : area === "dock"
        ? "layout.dockHint"
        : "layout.homeHint"
  );

  let dragged = $state<string>();
  let target = $state<string>();
  let announcement = $state("");
  const stopDrag = () => {
    dragged = target = undefined;
  };

  function save(ids: readonly string[]) {
    if (!validItems(area, ids)) return;
    prefs.set("layout", { ...prefs.current.layout, [area]: ids });
    announcement = "";
  }

  async function move(id: string, to: number, button?: EventTarget | null) {
    if (!items.includes(id) || to < 0 || to >= items.length || items[to] === id) return;
    const next = items.filter((item) => item !== id);
    next.splice(to, 0, id);
    save(next);
    announcement = `${nameFor(id)} · ${to + 1} / ${next.length}`;
    // Reordering a keyed node can detach it. Keep even a boundary arrow focusable.
    await tick();
    if (button instanceof HTMLButtonElement) button.focus();
  }

  function nameFor(id: string) {
    if (isNavigation) return navLabel(destination(id)!, text());
    return text().t(options.find((option) => option.id === id)!.labelKey);
  }
</script>

<div class="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-8">
  <Segmented
    label={text().t("layout.areaLabel")}
    options={areas.map((value) => ({ value, label: text().t(`layout.area.${value}`) }))}
    columns={2}
    value={area}
    onchange={(value) => {
      area = value;
      stopDrag();
      announcement = "";
    }}
  />
  <div class="flex items-end gap-2">
    <label class="flex min-w-0 flex-1 flex-col gap-1 text-xs font-bold text-muted">
      {text().t("layout.presetLabel")}
      <select
        class="chamfer min-h-10 bg-surf px-2 text-sm font-bold text-fg ring-1 ring-line2 ring-inset"
        value={preset ?? "custom"}
        onchange={(event) => {
          const choice = presets.find((p) => p === event.currentTarget.value);
          if (choice) save(presetItems(area, choice));
        }}
      >
        {#if !preset}<option disabled value="custom">{text().t("layout.custom")}</option>{/if}
        {#each presets as choice (choice)}
          <option value={choice}>{text().t(`layout.preset.${choice}`)}</option>
        {/each}
      </select>
    </label>
    <Button
      size="sm"
      disabled={preset === "default"}
      onclick={() => save(presetItems(area, "default"))}>{text().t("settings.reset")}</Button
    >
  </div>
  <Section title={text().t("layout.visible")} meta={String(items.length)}>
    <p id={hintId} class="text-xs text-muted">{text().t(hint)}</p>
    <span class="sr-only" role="status">{announcement}</span>
    <RowList as="ol" aria-label={text().t("layout.visible")} aria-describedby={hintId}>
      {#each items as id, i (id)}
        {@const name = nameFor(id)}
        {@const without = items.filter((item) => item !== id)}
        <li
          class={[
            "flex min-h-12 items-center gap-1 bg-surf pr-1 pl-2",
            target === id && dragged !== id && "ring-2 ring-hi ring-inset"
          ]}
          draggable={items.length > 1}
          ondragstart={(event) => {
            dragged = id;
            event.dataTransfer?.setData("text/plain", name);
          }}
          ondragend={stopDrag}
          ondragover={(event) => {
            if (!dragged) return;
            event.preventDefault();
            target = id;
          }}
          ondrop={(event) => {
            if (!dragged) return;
            event.preventDefault();
            void move(dragged, i);
            stopDrag();
          }}
        >
          <span
            class="flex min-w-0 flex-1 cursor-grab items-center gap-1 text-sm font-bold wrap-anywhere touch:cursor-auto"
          >
            {#if items.length > 1}<Icon
                icon={drag}
                class="shrink-0 text-muted touch:hidden!"
              />{/if}
            {name}
          </span>
          {#each [-1, 1] as step (step)}
            <Button
              size="sm"
              class="aria-disabled:opacity-40"
              aria-label={text().f(step < 0 ? "layout.up" : "layout.down", { name })}
              aria-disabled={i + step < 0 || i + step >= items.length}
              onclick={(event: MouseEvent) => move(id, i + step, event.currentTarget)}
              ><Icon icon={step < 0 ? arrowUp : arrowDown} /></Button
            >
          {/each}
          <Button
            size="sm"
            aria-label={text().f("layout.remove", { name })}
            disabled={!validItems(area, without)}
            aria-describedby={hintId}
            onclick={() => save(without)}><Icon icon={minus} /></Button
          >
        </li>
      {/each}
    </RowList>
  </Section>
  {#if available.length}
    <Section title={text().t("layout.available")} meta={String(available.length)}>
      {#snippet action()}
        {#if isNavigation}
          <Button size="sm" onclick={() => openLayer("oshi")}>{text().t("me.oshi.pick")}</Button>
        {/if}
      {/snippet}
      <RowList aria-label={text().t("layout.available")} aria-describedby={hintId}>
        {#each available as id (id)}
          {@const name = nameFor(id)}
          {@const next = [...items, id]}
          <li
            class="flex min-h-12 items-center justify-between gap-2 bg-surf pr-1 pl-3 text-sm font-bold wrap-anywhere"
          >
            {name}
            <Button
              size="sm"
              aria-label={text().f("layout.add", { name })}
              disabled={!validItems(area, next)}
              aria-describedby={hintId}
              onclick={() => save(next)}><Icon icon={plus} /></Button
            >
          </li>
        {/each}
      </RowList>
    </Section>
  {/if}
</div>
