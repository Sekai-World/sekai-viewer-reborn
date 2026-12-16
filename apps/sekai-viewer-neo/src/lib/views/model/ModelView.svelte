<script lang="ts">
  // The model viewer (spec III.8): a character's Live2D model or chibi, with its motions,
  // expressions and costumes; on desktops also both side by side. The view (kind, costume,
  // motion, expression, background) lives in the URL query, so a copied link opens the same
  // picture; whether side by side is the default is remembered on this device.
  import checkerboard from "@iconify-icons/mdi/checkerboard";
  import chevronDown from "@iconify-icons/mdi/chevron-down";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import closeIcon from "@iconify-icons/mdi/close";
  import contentCopy from "@iconify-icons/mdi/content-copy";
  import download from "@iconify-icons/mdi/download";
  import fullscreenIcon from "@iconify-icons/mdi/fullscreen";
  import fullscreenExit from "@iconify-icons/mdi/fullscreen-exit";
  import magnify from "@iconify-icons/mdi/magnify";
  import refresh from "@iconify-icons/mdi/refresh";
  import { onMount } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { MediaQuery } from "svelte/reactivity";
  import Icon from "#lib/components/Icon.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import type { ModelData } from "#lib/server/loaders/models.js";
  import { useView, withParam } from "../view-context.js";
  import {
    characterModels,
    costumeLabel,
    defaultModel,
    parseModelList,
    type Live2dListItem
  } from "./model-list.js";
  import {
    chibiAnimationLabel,
    costumeParts,
    expressionLabel,
    filterGroups,
    groupItems,
    groupParameters,
    live2dMotionLabel,
    UNIT_COSTUME_WORDS,
    type ModelGroup
  } from "./model-labels.js";
  import {
    defaultChibiAnimation,
    defaultLive2dMotion,
    fetchModelList,
    initialView,
    joinPngs,
    loadChibiStage,
    loadLive2dStage,
    MAX_ZOOM,
    MIN_ZOOM,
    type ModelStage
  } from "./model-runtime.js";
  import { StageSlot } from "./stage-slot.svelte.js";

  let { data }: { data: ModelData } = $props();
  const text = useText();
  const view = useView();

  type Single = "live2d" | "chibi";
  type Kind = Single | "both";
  type Background = "default" | "transparent" | "white";
  type AnySlot = StageSlot<Live2dListItem> | StageSlot<string>;

  // ---- side by side: desktops only, remembered on this device (localStorage `neo_model`) ----

  const STORAGE_KEY = "neo_model";
  const wide = new MediaQuery("min-width: 64rem", true);
  let mounted = $state(false);
  let sideBySide = $state(false);
  /** The single view side by side was chosen from: shown when the window gets too narrow. */
  let previousKind = $state<Single>("live2d");
  // Known after hydration, so the first render matches the server's.
  const desktop = $derived(mounted && wide.current);

  const saveSideBySide = (value: boolean): void => {
    sideBySide = value;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sideBySide: value }));
    } catch {
      // Storage full or blocked: the choice lasts this visit.
    }
  };

  onMount(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      sideBySide = (raw as { sideBySide?: unknown } | null)?.sideBySide === true;
    } catch {
      sideBySide = false;
    }
    mounted = true;
  });

  const params = $derived(view.url().searchParams);
  /** The view the URL (or, without one, the saved choice) asks for. */
  const asked = $derived.by<Kind>(() => {
    const value = params.get("kind");
    if (value === "live2d" || value === "chibi" || value === "both") return value;
    return sideBySide ? "both" : "live2d";
  });
  const kind = $derived<Kind>(asked === "both" && !desktop ? previousKind : asked);
  const background = $derived<Background>(
    params.get("bg") === "transparent" || params.get("bg") === "white"
      ? (params.get("bg") as Background)
      : "default"
  );
  const name = $derived(characterName(text(), data.subject.characterId));

  // ---- the costume lists ----

  let list = $state<Live2dListItem[] | null>(null);
  let listFailed = $state(false);
  const listSettled = $derived(list !== null || listFailed);
  const models = $derived(list === null ? [] : characterModels(list, data.subject.characterId));
  const supportUnit = $derived(data.subject.kind === "card" ? data.subject.supportUnit : null);
  // `costume` names a Live2D model (Live2D, side by side) or a chibi (chibi): the names differ.
  const costumeParam = $derived(params.get("costume"));
  const live2dModel = $derived(
    models.find((model) => model.modelBase === costumeParam) ?? defaultModel(models, supportUnit)
  );
  const namedChibi = $derived(data.chibis.find((chibi) => chibi.name === costumeParam)?.name);
  /** A chibi named by the URL, else the one of the Live2D costume, else the first. */
  const chibiName = $derived(
    namedChibi ??
      data.chibis.find((chibi) => chibi.live2d === live2dModel?.modelBase)?.name ??
      data.chibis[0]?.name ??
      null
  );

  // ---- the stages ----

  const live2d = new StageSlot(loadLive2dStage);
  const chibi = new StageSlot(loadChibiStage);
  /** What each stage shows (null: not shown, unknown yet, or none). */
  const live2dItem = $derived(kind === "chibi" ? null : live2dModel);
  // The chibi waits for the Live2D list when it follows the Live2D costume.
  const chibiTarget = $derived(
    kind === "live2d" || (namedChibi === undefined && !listSettled) ? null : chibiName
  );
  const shown = $derived<AnySlot[]>(
    kind === "both" ? [live2d, chibi] : kind === "chibi" ? [chibi] : [live2d]
  );
  const shownName = $derived(kind === "chibi" ? chibiTarget : (live2dItem?.modelBase ?? null));
  /** A costume's name from its asset name: "School uniform 01", "April Fools 2025 · School uniform". */
  const costumeName = (assetName: string): string => {
    const parts = costumeParts(costumeLabel(assetName));
    if (parts.length === 0) return text().t("model.costume.base");
    return parts
      .map(
        ({ word, raw, number }) =>
          (word === null
            ? raw
            : UNIT_COSTUME_WORDS[word]
              ? text().t(`unit.${UNIT_COSTUME_WORDS[word]}`)
              : text().t(`model.costume.word.${word}`)) + (number ? ` ${number}` : "")
      )
      .join(" ");
  };
  const costume = $derived(shownName ? costumeName(shownName) : "");
  /** Side by side, the chibi's motion has its own query key. */
  const chibiMotionKey = $derived(asked === "both" ? "chibimotion" : "motion");

  const loadList = (): (() => void) => {
    const controller = new AbortController();
    listFailed = false;
    fetchModelList(controller.signal)
      .then((raw) => (list = parseModelList(raw)))
      .catch(() => {
        if (!controller.signal.aborted) listFailed = true;
      });
    return () => controller.abort();
  };
  onMount(loadList);

  /** Plays the motion and expression the URL names, else the model's opening motion. */
  const openLive2d = (ready: ModelStage): void => {
    const wanted = params.get("motion");
    const motion =
      wanted && ready.motions.includes(wanted) ? wanted : defaultLive2dMotion(ready.motions);
    if (motion) live2d.playMotion(motion);
    const expression = params.get("expression");
    if (expression && ready.expressions.includes(expression)) live2d.playExpression(expression);
  };

  /** Plays the animation the URL names, else the chibi's default pose. */
  const openChibi = (ready: ModelStage): void => {
    const wanted = params.get(chibiMotionKey);
    const motion =
      wanted && ready.motions.includes(wanted) ? wanted : defaultChibiAnimation(ready.motions);
    if (motion) chibi.playMotion(motion);
  };

  /** One zoom for every stage, so the two models keep their sizes side by side. */
  let zoom = $state(initialView.zoom);
  $effect(() => {
    live2d.stage?.setView({ zoom, ...live2d.offset });
  });
  $effect(() => {
    chibi.stage?.setView({ zoom, ...chibi.offset });
  });
  const resetView = (): void => {
    zoom = initialView.zoom;
    live2d.offset = { x: initialView.x, y: initialView.y };
    chibi.offset = { x: initialView.x, y: initialView.y };
  };

  // ---- choices, all kept in the URL ----

  const setParams = (values: Record<string, string | null>): void => {
    let url = view.url();
    for (const [key, value] of Object.entries(values))
      url = new URL(withParam(url, key, value), url);
    view.setUrl(`${url.pathname}${url.search}`);
  };

  const chooseKind = (next: Kind): void => {
    const from = kind;
    if (next === from) return;
    if (next === "both" && from !== "both") previousKind = from;
    if (desktop) saveSideBySide(next === "both");
    resetView();
    // With side by side saved as the default, Live2D needs its own key in the URL.
    const values: Record<string, string | null> = {
      kind: next === "live2d" && !sideBySide ? null : next,
      chibimotion: null
    };
    if (from === "both" && next === "chibi") {
      // The chibi keeps its costume and motion.
      Object.assign(values, { costume: chibiTarget, motion: chibi.motion, expression: null });
    } else if (from === "chibi" && next === "both") {
      const match = data.chibis.find((item) => item.name === chibiTarget)?.live2d;
      Object.assign(values, {
        costume: models.some((model) => model.modelBase === match) ? match : null,
        motion: null,
        expression: null,
        chibimotion: chibi.motion
      });
    } else if (from === "chibi" || next === "chibi") {
      Object.assign(values, { costume: null, motion: null, expression: null });
    }
    // Between Live2D and side by side, the Live2D model keeps its costume, motion and expression.
    setParams(values);
  };

  const chooseCostume = (next: string): void => {
    resetView();
    costumeSheet = false;
    picked = {};
    setParams({ costume: next, motion: null, expression: null });
  };

  const playLive2dMotion = (next: string): void => {
    live2d.playMotion(next);
    setParams({ motion: next });
  };

  const playChibiMotion = (next: string): void => {
    chibi.playMotion(next);
    setParams({ [chibiMotionKey]: next });
  };

  const playExpression = (next: string): void => {
    live2d.playExpression(next);
    setParams({ expression: next });
  };

  // ---- moving a model: drag, pinch, wheel, double-click ----

  const clampZoom = (value: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
  const zoomBy = (factor: number): void => {
    zoom = clampZoom(zoom * factor);
  };
  /** The pointers down on a stage: one drags the model, two pinch the zoom. */
  const pointers: Record<number, { x: number; y: number }> = {};
  let drag: { slot: AnySlot; x: number; y: number; from: { x: number; y: number } } | null = null;
  let pinch: { distance: number; zoom: number } | null = null;
  const spread = (): number => {
    const [a, b] = Object.values(pointers);
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const startDrag = (slot: AnySlot, event: PointerEvent): void => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    const count = Object.keys(pointers).length;
    if (count === 2) {
      drag = null;
      pinch = { distance: Math.max(1, spread()), zoom };
    } else if (count === 1) {
      drag = { slot, x: event.clientX, y: event.clientY, from: { ...slot.offset } };
    }
  };
  const onpointermove = (event: PointerEvent): void => {
    if (!(event.pointerId in pointers)) return;
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    if (pinch) {
      zoom = clampZoom((pinch.zoom * spread()) / pinch.distance);
      return;
    }
    if (!drag) return;
    drag.slot.offset = {
      x: drag.from.x + event.clientX - drag.x,
      y: drag.from.y + event.clientY - drag.y
    };
  };
  const onpointerup = (event: PointerEvent): void => {
    delete pointers[event.pointerId];
    if (Object.keys(pointers).length < 2) pinch = null;
    drag = null;
  };
  const onwheel = (event: WheelEvent): void => {
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
  };

  // ---- full screen (where the browser has it) ----

  let stageArea = $state<HTMLElement>();
  let fullscreen = $state(false);
  let canFullscreen = $state(false);
  onMount(() => {
    canFullscreen = document.fullscreenEnabled === true;
    const sync = (): void => {
      fullscreen = document.fullscreenElement !== null && document.fullscreenElement === stageArea;
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  });
  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void stageArea?.requestFullscreen().catch(() => {});
  };

  // ---- motion and expression lists ----

  const live2dMotions = $derived(groupItems(live2d.stage?.motions ?? [], live2dMotionLabel));
  const expressions = $derived(groupItems(live2d.stage?.expressions ?? [], expressionLabel));
  // `z_…` animations are the rig's own templates, not poses.
  const chibiMotions = $derived(
    groupItems(
      (chibi.stage?.motions ?? []).filter((name) => !name.startsWith("z_")),
      chibiAnimationLabel
    )
  );
  let query = $state("");
  /** Face sets of the units' story costumes are named like those costumes. */
  const faceUnits = UNIT_COSTUME_WORDS;
  const groupName = (key: string, faces: boolean): string =>
    key === ""
      ? text().t(faces ? "model.group.common" : "model.group.other")
      : faces && faceUnits[key]
        ? text().t(`unit.${faceUnits[key]}`)
        : key;
  const labelOf = (groups: readonly ModelGroup[], name: string | null): string =>
    (name && groups.flatMap((group) => group.items).find((item) => item.name === name)?.label) ||
    "—";
  const groupOf = (groups: readonly ModelGroup[], name: string | null): string | undefined =>
    groups.find((group) => group.items.some((item) => item.name === name))?.key;

  /** On phones each list shows one set at a time; null follows the playing item. */
  let picked = $state<Record<string, string | null>>({});
  const shownGroup = (id: string, groups: readonly ModelGroup[], current: string | null) => {
    const wanted = picked[id];
    return (
      groups.find((group) => group.key === wanted) ??
      groups.find((group) => group.key === groupOf(groups, current)) ??
      groups[0]
    );
  };
  let costumeSheet = $state(false);

  // ---- Live2D parameters: held by the visitor over the motions ----

  /** The desktop list column shows the motions or the parameters. */
  let panel = $state<"lists" | "parameters">("lists");
  const navPanel = $derived(kind === "chibi" ? "lists" : panel);
  let parameterSheet = $state(false);
  /** The parameters the visitor holds, by ID. */
  let held = $state<Record<string, number>>({});
  /** The parameters' values as last drawn, read while the panel is open. */
  let values = $state.raw<Float32Array>(new Float32Array(0));
  const parameterSets = $derived(groupParameters(live2d.stage?.parameters ?? [], query));
  $effect(() => {
    // A new model starts free.
    void live2d.stage;
    held = {};
  });
  $effect(() => {
    const stage = live2d.stage;
    if (stage === null || !(navPanel === "parameters" || parameterSheet)) return;
    const read = (): void => {
      values = stage.parameterValues();
    };
    read();
    const timer = setInterval(read, 100);
    return () => clearInterval(timer);
  });
  const setParameter = (id: string, value: number | null): void => {
    live2d.stage?.setParameter(id, value);
    const next = { ...held };
    if (value === null) delete next[id];
    else next[id] = value;
    held = next;
  };
  const resetParameters = (): void => {
    for (const id of Object.keys(held)) live2d.stage?.setParameter(id, null);
    held = {};
  };
  const heldCount = $derived(Object.keys(held).length);

  // ---- another character ----

  /** Every character by unit: Leo/need … Nightcord, then the Virtual Singers. */
  const characterRows = [0, 1, 2, 3, 4].map((unit) =>
    Array.from({ length: 4 }, (_, index) => unit * 4 + index + 1)
  );
  characterRows.push([21, 22, 23, 24, 25, 26]);
  let characterPicker = $state(false);
  const chooseCharacter = (id: number): void => {
    characterPicker = false;
    if (data.subject.kind === "character" && id === data.subject.characterId) return;
    const url = view.url();
    const next = new URL(`/model/character-${id}`, url);
    for (const key of ["region", "kind", "bg"]) {
      const value = url.searchParams.get(key);
      if (value !== null) next.searchParams.set(key, value);
    }
    resetView();
    const href = `${next.pathname}${next.search}`;
    // A page loads the other character's data by navigating; a layer by its new URL.
    if (view.mode === "page") navigate(href, { replace: true, reset: false });
    else view.setUrl(href);
  };
  const onkeydowncapture = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !(characterPicker || parameterSheet || costumeSheet)) return;
    event.stopPropagation();
    event.preventDefault();
    characterPicker = false;
    parameterSheet = false;
    costumeSheet = false;
  };

  // ---- save and share ----

  let copied = $state(false);
  let saveFailed = $state(false);
  let saving = $state(false);
  const ready = $derived(shown.every((slot) => slot.status === "ready"));

  /** Saves the stage as a PNG; side by side, both stages in one picture, Live2D on the left. */
  const save = async (): Promise<void> => {
    const stages = shown.map((slot) => slot.stage);
    if (stages.length === 0 || stages.some((stage) => stage === null)) return;
    saveFailed = false;
    saving = true;
    // Let the button show "Saving…" before the snapshots hold the main thread.
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    const color =
      background === "transparent"
        ? null
        : background === "white"
          ? "#ffffff"
          : getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || null;
    let blob: Blob | null;
    try {
      const parts = await Promise.all(stages.map((stage) => stage?.snapshot(color) ?? null));
      blob =
        parts.length === 1
          ? parts[0]
          : parts.every((part) => part !== null)
            ? await joinPngs(parts as Blob[], color)
            : null;
    } catch {
      blob = null;
    }
    saving = false;
    if (!blob) {
      saveFailed = true;
      return;
    }
    const names =
      kind === "both"
        ? [live2dItem?.modelBase, chibiTarget]
        : [shownName, kind === "chibi" ? chibi.motion : live2d.motion];
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `${names.filter(Boolean).join("_")}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };

  const copyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(view.url().href);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      copied = false;
    }
  };

  const kindOptions = $derived<{ value: Kind; label: string }[]>([
    { value: "live2d", label: text().t("model.kind.live2d") },
    { value: "chibi", label: text().t("model.kind.chibi") },
    ...(desktop ? [{ value: "both" as const, label: text().t("model.kind.both") }] : [])
  ]);
  const stageBackground = $derived(
    background === "white"
      ? "bg-white"
      : background === "transparent"
        ? "bg-[repeating-conic-gradient(var(--line)_0_25%,var(--surf)_0_50%)] bg-size-[20px_20px]"
        : "lanes bg-bg"
  );
  const listItemClass =
    "chamfer press flex min-h-10 w-full items-center px-3 text-left text-sm font-bold";
  const headingClass = "font-mono text-[11px] tracking-[.1em] text-muted uppercase";
  const zoomButton =
    "press min-h-11 min-w-11 border border-line2 font-bold hover:text-hi disabled:opacity-40";
  /** The costumes: the current models (`v2_`) first, the first-generation ones after. */
  const costumes = $derived.by(() => {
    const names =
      kind === "chibi"
        ? data.chibis.map((item) => item.name)
        : models.map((model) => model.modelBase);
    return {
      current: names.filter((item) => item.startsWith("v2_")),
      older: names.filter((item) => !item.startsWith("v2_"))
    };
  });
  const motionLabel = $derived(
    kind === "chibi"
      ? labelOf(chibiMotions, chibi.motion)
      : labelOf(live2dMotions, live2d.motion) +
          (kind === "both" ? ` / ${labelOf(chibiMotions, chibi.motion)}` : "")
  );
</script>

<svelte:window {onkeydowncapture} />

<svelte:head>
  {#if view.mode === "page"}<title
      >{text().f("page.title", { page: `${name} · ${text().t("layer.model")}` })}</title
    >{/if}
</svelte:head>

{#snippet stageBox(
  slot: AnySlot,
  attachment: Attachment<HTMLElement>,
  stageKind: Single,
  empty: boolean,
  failed: boolean,
  retry: () => void
)}
  {@const label = text().t(stageKind === "chibi" ? "model.kind.chibi" : "model.kind.live2d")}
  <div
    class={[
      "relative min-h-0 touch-none overflow-hidden select-none",
      kind === "both" && stageKind === "live2d" && "border-r border-line"
    ]}
    role="img"
    aria-label={kind === "both" ? `${name} · ${label}` : name}
    onpointerdown={(event) => startDrag(slot, event)}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    {onwheel}
    ondblclick={resetView}
  >
    <div {@attach attachment} class="absolute inset-0"></div>
    {#if kind === "both"}
      <span
        class="chamfer pointer-events-none absolute top-3 left-3 bg-bg px-3 py-0.5 text-xs font-black"
        aria-hidden="true">{label}</span
      >
    {/if}
    {#if failed}
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p class="text-sm font-bold">{text().t("model.failed")}</p>
        <Chip onclick={retry}><Icon icon={refresh} size={16} />{text().t("model.retry")}</Chip>
      </div>
    {:else if empty}
      <p
        class="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted"
      >
        {text().t(stageKind === "chibi" ? "model.noChibi" : "model.noLive2d")}
      </p>
    {:else if slot.status !== "ready"}
      <p
        class="absolute inset-0 flex animate-pulse items-center justify-center text-sm text-muted"
        role="status"
      >
        {text().t("model.loading")}
      </p>
    {/if}
  </div>
{/snippet}

<!-- Desktop: a set's items as a vertical list. -->
{#snippet groupList(
  groups: readonly ModelGroup[],
  slot: AnySlot,
  current: string | null,
  play: (name: string) => void,
  faces: boolean
)}
  {#each filterGroups(groups, query) as group (group.key)}
    <div class="flex flex-col gap-1">
      {#if groups.length > 1}
        <p class={[headingClass, "pt-1.5", !faces && "normal-case"]}>
          {groupName(group.key, faces)}
        </p>
      {/if}
      {#each group.items as item (item.name)}
        <button
          type="button"
          class={[
            listItemClass,
            current === item.name ? "bg-brand text-brand-fg" : "bg-bg hover:text-hi"
          ]}
          aria-pressed={current === item.name}
          onclick={() => play(item.name)}>{item.label}</button
        >
      {/each}
    </div>
  {:else}
    <p class="text-xs text-muted">
      {text().t(slot.status === "ready" || query ? "model.none" : "model.loading")}
    </p>
  {/each}
{/snippet}

<!-- Phones: one set at a time as a row of chips, the set chosen in front. -->
{#snippet chipRow(
  id: string,
  heading: string,
  groups: readonly ModelGroup[],
  current: string | null,
  play: (name: string) => void,
  faces: boolean
)}
  {@const group = shownGroup(id, groups, current)}
  <div class="flex items-center gap-1.5">
    <span class="shrink-0 text-[11px] font-bold text-muted">{heading}</span>
    {#if groups.length > 1 && group}
      <select
        class="min-h-9 max-w-24 shrink-0 border border-line2 bg-surf px-1 text-xs font-bold"
        aria-label={`${heading} · ${text().t("model.group")}`}
        value={group.key}
        onchange={(event) => (picked = { ...picked, [id]: event.currentTarget.value })}
      >
        {#each groups as option (option.key)}
          <option value={option.key}>{groupName(option.key, faces)}</option>
        {/each}
      </select>
    {/if}
    <div class="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
      {#if group}
        {#each group.items as item (item.name)}
          <Chip pressed={current === item.name} onclick={() => play(item.name)}>{item.label}</Chip>
        {/each}
      {:else}
        <span class="text-xs text-muted">{text().t("model.loading")}</span>
      {/if}
    </div>
  </div>
{/snippet}

<!-- The Live2D parameters as sliders, by set; a held one shows its reset. -->
{#snippet parameterList()}
  {@const stage = live2d.stage}
  {#if stage === null}
    <p class="text-xs text-muted">{text().t("model.loading")}</p>
  {:else}
    {#each parameterSets as group (group.key)}
      <section class="flex flex-col gap-1">
        <h4 class={[headingClass, "pt-1.5"]}>{text().t(`model.param.group.${group.key}`)}</h4>
        {#each group.items as item (item.id)}
          {@const parameter = stage.parameters[item.index]}
          {@const isHeld = item.id in held}
          {@const value = held[item.id] ?? values[item.index] ?? parameter?.initial ?? 0}
          {#if parameter}
            <div class="flex flex-col">
              <div class="flex min-h-10 items-center gap-2">
                <label
                  for={`param-${item.id}`}
                  class={["min-w-0 flex-1 truncate text-xs font-bold", isHeld && "text-hi"]}
                  title={item.id}>{item.label}</label
                >
                <span class="font-mono text-[11px] text-muted tabular-nums">{value.toFixed(2)}</span
                >
                {#if isHeld}
                  <button
                    type="button"
                    class="press -mr-1.5 flex size-10 items-center justify-center hover:text-hi"
                    aria-label={text().f("model.param.reset", { name: item.label })}
                    onclick={() => setParameter(item.id, null)}
                    ><Icon icon={refresh} size={16} /></button
                  >
                {/if}
              </div>
              <input
                id={`param-${item.id}`}
                type="range"
                class="h-6 w-full accent-brand"
                min={parameter.min}
                max={parameter.max}
                step={(parameter.max - parameter.min) / 200 || 0.01}
                {value}
                oninput={(event) => setParameter(item.id, event.currentTarget.valueAsNumber)}
              />
            </div>
          {/if}
        {/each}
      </section>
    {:else}
      <p class="text-xs text-muted">{text().t("model.none")}</p>
    {/each}
  {/if}
{/snippet}

{#snippet parameterTools()}
  <div class="flex items-center gap-2">
    <label class="relative flex min-w-0 flex-1 items-center">
      <Icon icon={magnify} size={16} class="pointer-events-none absolute left-2.5 text-muted" />
      <input
        type="search"
        bind:value={query}
        class="min-h-10 w-full border border-line2 bg-surf pr-2 pl-8 text-sm"
        placeholder={text().t("model.param.filter")}
        aria-label={text().t("model.param.filter")}
      />
    </label>
    <button
      type="button"
      class="press flex size-10 shrink-0 items-center justify-center border border-line2 hover:text-hi disabled:opacity-40"
      aria-label={text().t("model.param.resetAll")}
      title={text().t("model.param.resetAll")}
      disabled={heldCount === 0}
      onclick={resetParameters}><Icon icon={refresh} size={18} /></button
    >
  </div>
{/snippet}

{#snippet costumeRows(items: readonly string[])}
  <ul class="flex flex-col gap-px border border-line bg-line">
    {#each items as item (item)}
      {@const chosen = item === (kind === "chibi" ? chibiTarget : live2dItem?.modelBase)}
      <li>
        <button
          type="button"
          class={[
            "flex min-h-11 w-full items-center border-l-4 px-3 text-left text-sm font-bold",
            chosen ? "border-hi bg-bg" : "border-transparent bg-surf hover:text-hi"
          ]}
          aria-pressed={chosen}
          onclick={() => chooseCostume(item)}>{costumeName(item)}</button
        >
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet costumeList()}
  {#if costumes.current.length + costumes.older.length > 0}
    {@render costumeRows(costumes.current)}
    {#if costumes.older.length > 0}
      {#if costumes.current.length > 0}
        <h4 class={[headingClass, "pt-2"]}>{text().t("model.costume.older")}</h4>
      {/if}
      {@render costumeRows(costumes.older)}
    {/if}
  {:else if list === null && !listFailed && kind !== "chibi"}
    <p class="text-xs text-muted">{text().t("model.loading")}</p>
  {:else}
    <p class="text-xs text-muted">
      {text().t(kind === "chibi" ? "model.noChibi" : "model.noLive2d")}
    </p>
  {/if}
{/snippet}

<div
  class={[
    "@container flex flex-col",
    view.mode === "page"
      ? "h-[calc(100dvh-3.5rem-var(--dock-space))] lg:h-[calc(100dvh-var(--shell-top))]"
      : "h-full"
  ]}
>
  <header class="relative flex shrink-0 items-center gap-3 border-b border-line px-4 py-2">
    <div class="flex min-w-0 flex-1 flex-col">
      {#if data.subject.kind === "card"}
        <p class="truncate text-xs text-muted">{data.subject.title}</p>
      {/if}
      <h2 class="min-w-0 text-base/tight font-black">
        <button
          type="button"
          class="press -ml-1 flex min-h-11 max-w-full items-center gap-2 px-1 text-left hover:text-hi"
          aria-haspopup="dialog"
          aria-expanded={characterPicker}
          aria-label={`${name} · ${text().t("model.character.choose")}`}
          onclick={() => (characterPicker = !characterPicker)}
        >
          <CharAvatar id={data.subject.characterId} size={28} />
          <span class="truncate"
            >{name}{#if shownName}<span class="mx-1 text-muted" aria-hidden="true">·</span
              >{costume}{/if}</span
          >
          <Icon icon={chevronDown} size={18} class="shrink-0 text-muted" />
        </button>
      </h2>
    </div>
    <div class={["shrink-0", desktop ? "w-72" : "w-44"]}>
      <Segmented
        label={text().t("model.kind")}
        options={kindOptions}
        value={kind}
        onchange={chooseKind}
      />
    </div>
    {#if characterPicker}
      <div
        class="absolute top-full left-0 z-30 flex w-full max-w-md flex-col gap-1.5 border border-line bg-surf p-3"
        role="dialog"
        aria-label={text().t("model.character.choose")}
      >
        {#each characterRows as row, index (index)}
          <div class="flex flex-wrap gap-1">
            {#each row as id (id)}
              {@const selected = id === data.subject.characterId}
              <button
                type="button"
                class="press flex size-11 items-center justify-center"
                aria-label={characterName(text(), id)}
                aria-pressed={selected}
                onclick={() => chooseCharacter(id)}
              >
                <CharAvatar {id} size={36} {selected} />
              </button>
            {/each}
          </div>
        {/each}
      </div>
    {/if}
  </header>
  {#if characterPicker}
    <button
      type="button"
      class="fixed inset-0 z-20 cursor-default"
      tabindex="-1"
      aria-label={text().t("model.character.close")}
      onclick={() => (characterPicker = false)}
    ></button>
  {/if}

  <div
    class="relative flex min-h-0 flex-1 flex-col @4xl:grid @4xl:grid-cols-[15rem_minmax(0,1fr)_18rem]"
  >
    <!-- Motions and expressions (desktop) -->
    <nav
      class="no-scrollbar hidden min-h-0 flex-col gap-3 overflow-y-auto border-r border-line p-4 @4xl:flex"
      aria-label={text().t("model.lists")}
    >
      {#if kind !== "chibi"}
        <Segmented
          label={text().t("model.panel")}
          options={[
            { value: "lists", label: text().t("model.panel.motions") },
            { value: "parameters", label: text().t("model.panel.parameters") }
          ]}
          value={navPanel}
          onchange={(value) => (panel = value)}
        />
      {/if}
      {#if navPanel === "parameters"}
        {@render parameterTools()}
        {@render parameterList()}
      {:else}
        <label class="relative flex items-center">
          <Icon icon={magnify} size={16} class="pointer-events-none absolute left-2.5 text-muted" />
          <input
            type="search"
            bind:value={query}
            class="min-h-10 w-full border border-line2 bg-surf pr-2 pl-8 text-sm"
            placeholder={text().t("model.filter")}
            aria-label={text().t("model.filter")}
          />
        </label>
        {#if kind !== "chibi"}
          <section class="flex flex-col gap-1">
            <h3 class={headingClass}>
              {text().t(kind === "both" ? "model.motion.live2d" : "model.motion")}
            </h3>
            {@render groupList(live2dMotions, live2d, live2d.motion, playLive2dMotion, false)}
          </section>
          <section class="flex flex-col gap-1">
            <h3 class={headingClass}>{text().t("model.expression")}</h3>
            {@render groupList(expressions, live2d, live2d.expression, playExpression, true)}
          </section>
        {/if}
        {#if kind !== "live2d"}
          <section class="flex flex-col gap-1">
            <h3 class={headingClass}>
              {text().t(kind === "both" ? "model.motion.chibi" : "model.motion")}
            </h3>
            {@render groupList(chibiMotions, chibi, chibi.motion, playChibiMotion, false)}
          </section>
        {/if}
      {/if}
    </nav>

    <!-- The stages -->
    <section
      bind:this={stageArea}
      class={["relative min-h-0 flex-1", stageBackground]}
      aria-label={text().t("model.stage")}
    >
      <div class={["absolute inset-0 grid", kind === "both" && "grid-cols-2"]}>
        {#if kind !== "chibi"}
          {@render stageBox(
            live2d,
            live2d.attach(live2dItem, openLive2d),
            "live2d",
            list !== null && !live2dItem,
            listFailed || live2d.status === "failed",
            () => {
              if (listFailed) loadList();
              else live2d.attempt += 1;
            }
          )}
        {/if}
        {#if kind !== "live2d"}
          {@render stageBox(
            chibi,
            chibi.attach(chibiTarget, openChibi),
            "chibi",
            listSettled && chibiName === null,
            chibi.status === "failed",
            () => (chibi.attempt += 1)
          )}
        {/if}
      </div>
      <p
        class="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-5rem)] truncate font-mono text-[11px] text-muted"
        aria-live="polite"
      >
        {kind === "chibi"
          ? text().f("model.status.motion", { motion: motionLabel })
          : text().f("model.status", {
              motion: motionLabel,
              expression: labelOf(expressions, live2d.expression)
            })}
      </p>
      {#if canFullscreen}
        <button
          type="button"
          class="press absolute right-2 bottom-2 flex size-11 items-center justify-center bg-surf/80 hover:text-hi"
          aria-label={text().t(fullscreen ? "model.fullscreen.exit" : "model.fullscreen")}
          aria-pressed={fullscreen}
          onclick={toggleFullscreen}
        >
          <Icon icon={fullscreen ? fullscreenExit : fullscreenIcon} />
        </button>
      {/if}
    </section>

    <!-- Phones: motions, expressions and actions under the stage -->
    <div class="flex shrink-0 flex-col gap-2 border-t border-line bg-surf p-2 @4xl:hidden">
      {#if kind === "chibi"}
        {@render chipRow(
          "chibi",
          text().t("model.motion"),
          chibiMotions,
          chibi.motion,
          playChibiMotion,
          false
        )}
      {:else}
        {@render chipRow(
          "live2d",
          text().t("model.motion"),
          live2dMotions,
          live2d.motion,
          playLive2dMotion,
          false
        )}
        {@render chipRow(
          "expression",
          text().t("model.expression"),
          expressions,
          live2d.expression,
          playExpression,
          true
        )}
      {/if}
      <div
        class={["grid gap-1.5", kind === "chibi" ? "grid-cols-3" : "grid-cols-[1fr_1fr_auto_1fr]"]}
      >
        <button
          type="button"
          class="chamfer press flex min-h-11 items-center justify-center gap-0.5 bg-bg px-1 text-sm font-bold"
          aria-expanded={costumeSheet}
          onclick={() => (costumeSheet = true)}
          >{text().t("model.costume")}<Icon icon={chevronRight} size={16} /></button
        >
        {#if kind !== "chibi"}
          <button
            type="button"
            class="chamfer press flex min-h-11 items-center justify-center gap-0.5 bg-bg px-1 text-sm font-bold"
            aria-expanded={parameterSheet}
            onclick={() => (parameterSheet = true)}
            >{text().t("model.param.short")}<Icon icon={chevronRight} size={16} /></button
          >
        {/if}
        <button
          type="button"
          class={[
            "chamfer press flex min-h-11 items-center justify-center px-2 text-sm font-bold",
            kind !== "chibi" && "w-11",
            background === "transparent" ? "bg-brand text-brand-fg" : "bg-bg"
          ]}
          aria-pressed={background === "transparent"}
          aria-label={kind === "chibi" ? undefined : text().t("model.background.transparent")}
          title={text().t("model.background.transparent")}
          onclick={() => setParams({ bg: background === "transparent" ? null : "transparent" })}
        >
          {#if kind === "chibi"}{text().t("model.background.transparent")}{:else}<Icon
              icon={checkerboard}
              size={20}
            />{/if}
        </button>
        <button
          type="button"
          class="chamfer press flex min-h-11 items-center justify-center gap-1 bg-brand px-2 text-sm font-bold text-brand-fg disabled:opacity-50"
          disabled={!ready || saving}
          aria-busy={saving}
          onclick={save}
          ><Icon icon={download} size={16} />{text().t(
            saving ? "model.saving" : "model.save.short"
          )}</button
        >
      </div>
      {#if saveFailed}<p class="text-xs text-muted" role="status">
          {text().t("model.saveFailed")}
        </p>{/if}
    </div>

    <!-- Costume, background, view, save (desktop) -->
    <aside
      class="no-scrollbar hidden min-h-0 flex-col gap-2.5 overflow-y-auto border-l border-line bg-surf p-4 @4xl:flex"
      aria-label={text().t("model.options")}
    >
      <h3 class={headingClass}>{text().t("model.costume")}</h3>
      {@render costumeList()}

      <h3 class={[headingClass, "pt-2"]}>{text().t("model.background")}</h3>
      <Segmented
        label={text().t("model.background")}
        options={[
          { value: "default", label: text().t("model.background.default") },
          { value: "transparent", label: text().t("model.background.transparent") },
          { value: "white", label: text().t("model.background.white") }
        ]}
        value={background}
        onchange={(value) => setParams({ bg: value === "default" ? null : value })}
      />

      <h3 class={[headingClass, "pt-2"]}>{text().t("model.view")}</h3>
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class={zoomButton}
          aria-label={text().t("model.zoomOut")}
          disabled={zoom <= MIN_ZOOM}
          onclick={() => zoomBy(1 / 1.25)}>−</button
        >
        <span class="min-w-14 text-center font-mono text-sm">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          class={zoomButton}
          aria-label={text().t("model.zoomIn")}
          disabled={zoom >= MAX_ZOOM}
          onclick={() => zoomBy(1.25)}>+</button
        >
        <Chip onclick={resetView} class="ml-auto">{text().t("model.reset")}</Chip>
      </div>

      <div class="mt-auto flex flex-col gap-1.5 pt-3">
        <button
          type="button"
          class="chamfer press flex min-h-11 items-center justify-center gap-2 bg-brand px-3 text-sm font-black text-brand-fg disabled:opacity-50"
          disabled={!ready || saving}
          aria-busy={saving}
          onclick={save}
        >
          <Icon icon={download} size={18} />{text().t(
            saving ? "model.saving" : kind === "both" ? "model.save.both" : "model.save"
          )}
        </button>
        {#if saveFailed}<p class="text-xs text-muted" role="status">
            {text().t("model.saveFailed")}
          </p>{/if}
        <button
          type="button"
          class="press flex min-h-11 items-center justify-center gap-2 border border-line2 px-3 text-sm font-bold hover:text-hi"
          onclick={copyLink}
        >
          <Icon icon={contentCopy} size={16} />{text().t(
            copied ? "model.copied" : "model.copyLink"
          )}
        </button>
      </div>
    </aside>

    <!-- Phones: the costumes as a sheet over the panel -->
    {#if costumeSheet}
      <button
        type="button"
        class="absolute inset-0 z-10 bg-scrim @4xl:hidden"
        aria-label={text().t("model.costume.close")}
        onclick={() => (costumeSheet = false)}
      ></button>
      <div
        class="absolute inset-x-0 bottom-0 z-10 flex max-h-[70%] flex-col border-t border-line bg-surf @4xl:hidden"
        role="dialog"
        aria-label={text().t("model.costume")}
      >
        <div class="flex shrink-0 items-center justify-between pl-4">
          <h3 class="text-sm font-black">{text().t("model.costume")}</h3>
          <button
            type="button"
            class="press flex size-11 items-center justify-center hover:text-hi"
            aria-label={text().t("model.costume.close")}
            onclick={() => (costumeSheet = false)}><Icon icon={closeIcon} /></button
          >
        </div>
        <div class="min-h-0 overflow-y-auto px-2 pb-2">{@render costumeList()}</div>
      </div>
    {/if}

    <!-- Phones: the parameters as a sheet; the stage stays in view above it -->
    {#if parameterSheet}
      <div
        class="absolute inset-x-0 bottom-0 z-10 flex max-h-[55%] flex-col border-t border-line bg-surf @4xl:hidden"
        role="dialog"
        aria-label={text().t("model.panel.parameters")}
      >
        <div class="flex shrink-0 items-center justify-between pl-4">
          <h3 class="text-sm font-black">{text().t("model.panel.parameters")}</h3>
          <button
            type="button"
            class="press flex size-11 items-center justify-center hover:text-hi"
            aria-label={text().t("model.param.close")}
            onclick={() => (parameterSheet = false)}><Icon icon={closeIcon} /></button
          >
        </div>
        <div class="flex min-h-0 flex-col gap-2 overflow-y-auto px-4 pb-3">
          {@render parameterTools()}
          {@render parameterList()}
        </div>
      </div>
    {/if}
  </div>
</div>
