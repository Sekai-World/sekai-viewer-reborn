<script lang="ts">
  import { useText } from "#lib/i18n/context.js";
  import { openLayer, pageUrl } from "#lib/layers/controller.js";
  import { destination, matchingPin, namedPin, navLabel, validItems } from "#lib/prefs/layout.js";
  import { pinTarget } from "#lib/prefs/pins.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import Button from "./content/Button.svelte";
  import Empty from "./content/Empty.svelte";
  import RowList from "./content/RowList.svelte";
  import SheetBody from "./content/SheetBody.svelte";

  const text = useText();
  const areas = ["sidebar", "dock"] as const;
  const item = $derived(destination(pinTarget(pageUrl()) ?? ""));
  const filtered = $derived(item?.id.startsWith("find:"));
  const layout = $derived(prefs.current.layout);
  let edited = $state<string>();
  let feedback = $state("");

  const suggested = $derived.by(() => {
    if (!item || !filtered) return "";
    const ids = [...layout.sidebar, ...layout.dock];
    const existing = matchingPin(ids, item.id);
    const saved = existing && destination(existing)?.label;
    if (saved) return saved;
    const labels = new Set(ids.map((id) => destination(id)?.label));
    const name = navLabel(item, text()).slice(0, 18);
    for (let number = 1; number <= ids.length + 1; number++) {
      const label = text().f("layout.filterName", { name, number });
      if (!labels.has(label)) return label;
    }
    return name;
  });
  const label = $derived((edited ?? suggested).trim());
  const invalid = $derived(filtered && (!label || label.length > 24));
</script>

<SheetBody>
  {#if item}
    <p class="font-bold">{navLabel(item, text())}</p>
    {#if filtered && areas.some((area) => !matchingPin(layout[area], item.id))}
      <label class="flex flex-col gap-1 text-sm font-bold">
        {text().t("layout.pinName")}
        <input
          class="min-h-11 border border-line2 bg-surf px-3 text-base font-normal"
          required
          maxlength={24}
          value={edited ?? suggested}
          aria-invalid={invalid}
          oninput={(event) => (edited = event.currentTarget.value)}
        />
      </label>
    {/if}
    <RowList>
      {#each areas as area (area)}
        {@const title = text().t(`layout.area.${area}`)}
        {@const ids = layout[area]}
        {@const pinned = matchingPin(ids, item.id)}
        {@const next = pinned
          ? ids.filter((id) => id !== pinned)
          : [...ids, namedPin(item.id, label)]}
        {@const blocked = !validItems(area, pinned ? next : [...ids, item.id])}
        {@const action = text().t(pinned ? "layout.unpin" : "layout.pin")}
        <li class="flex min-h-14 items-center justify-between gap-3 bg-surf px-3 py-2">
          <div class="min-w-0 text-sm font-bold wrap-anywhere">
            {title}
            {#if pinned && filtered}<p class="font-normal">{destination(pinned)?.label}</p>{/if}
            {#if blocked}
              <p class="text-xs font-normal text-muted">
                {text().t(
                  !pinned
                    ? "layout.full"
                    : area === "sidebar"
                      ? "layout.sidebarHint"
                      : "layout.dockHint"
                )}
              </p>
            {/if}
          </div>
          <Button
            variant={pinned ? "secondary" : "primary"}
            size="lg"
            aria-label={`${action} · ${title}`}
            disabled={blocked || (!pinned && invalid)}
            onclick={() => {
              if (!validItems(area, next)) return;
              feedback = `${title} · ${text().t(pinned ? "layout.pinRemoved" : "layout.pinSaved")}`;
              prefs.set("layout", { ...prefs.current.layout, [area]: next });
            }}>{action}</Button
          >
        </li>
      {/each}
    </RowList>
    <p role="status" class="text-sm font-bold text-hi empty:hidden">{feedback}</p>
  {:else}
    <Empty>{text().t("layout.pinUnavailable")}</Empty>
  {/if}
  <Button size="lg" onclick={() => openLayer("personalize")}>{text().t("layout.pinManage")}</Button>
</SheetBody>
