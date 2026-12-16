<script lang="ts">
  // The model viewer (spec III.8): a character's Live2D model or chibi, with its motions,
  // expressions and costumes; on desktops also both side by side. The view (kind, costume,
  // motion, expression, background) lives in the URL query, so a copied link opens the same
  // picture; whether side by side is the default is remembered on this device.
  import contentCopy from "@iconify-icons/mdi/content-copy";
  import download from "@iconify-icons/mdi/download";
  import refresh from "@iconify-icons/mdi/refresh";
  import { onMount } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { MediaQuery } from "svelte/reactivity";
  import Icon from "#lib/components/Icon.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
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
  const costume = $derived(shownName ? costumeLabel(shownName) : "");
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

  // ---- moving a model: drag, wheel, double-click ----

  let drag: { slot: AnySlot; x: number; y: number; from: { x: number; y: number } } | null = null;
  const clampZoom = (value: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
  const zoomBy = (factor: number): void => {
    zoom = clampZoom(zoom * factor);
  };
  const startDrag = (slot: AnySlot, event: PointerEvent): void => {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { slot, x: event.clientX, y: event.clientY, from: { ...slot.offset } };
  };
  const onpointermove = (event: PointerEvent): void => {
    if (!drag) return;
    drag.slot.offset = {
      x: drag.from.x + event.clientX - drag.x,
      y: drag.from.y + event.clientY - drag.y
    };
  };
  const onpointerup = (): void => {
    drag = null;
  };
  const onwheel = (event: WheelEvent): void => {
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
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
  const rowClass = "flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left";
  const listClass =
    "no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 @4xl:flex-col @4xl:overflow-x-visible @4xl:overflow-y-auto";
</script>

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
  <div class="flex min-w-0 flex-col gap-2">
    <div
      class={[
        "relative h-[min(60vh,32rem)] touch-none overflow-hidden border border-line select-none @4xl:h-[min(70vh,40rem)]",
        stageBackground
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
          class="pointer-events-none absolute top-2 left-2 border border-line bg-surf px-1.5 py-0.5 text-xs font-bold"
          aria-hidden="true">{label}</span
        >
      {/if}
      {#if failed}
        <div
          class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
        >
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
    <p class="font-mono text-xs text-muted" aria-live="polite">
      {text().f("model.status", {
        motion: slot.motion ?? "—",
        expression: stageKind === "chibi" ? "—" : (slot.expression ?? "—")
      })}
    </p>
  </div>
{/snippet}

{#snippet motionPicker(slot: AnySlot, heading: string, play: (name: string) => void)}
  <div class="flex flex-col gap-1.5">
    <h3 class="tick-heading text-[15px] font-black">{heading}</h3>
    {#if slot.stage && slot.stage.motions.length > 0}
      <div class={[listClass, kind === "both" ? "@4xl:max-h-[24vh]" : "@4xl:max-h-[40vh]"]}>
        {#each slot.stage.motions as item (item)}
          <Chip pressed={slot.motion === item} onclick={() => play(item)} class="font-mono text-xs"
            >{item}</Chip
          >
        {/each}
      </div>
    {:else}
      <p class="text-xs text-muted">
        {text().t(slot.status === "ready" ? "model.none" : "model.loading")}
      </p>
    {/if}
  </div>
{/snippet}

<div class="@container flex flex-col gap-4 p-4">
  <header class="flex flex-col gap-0.5">
    {#if data.subject.kind === "card"}
      <p class="truncate text-xs text-muted">{data.subject.title}</p>
    {/if}
    <h2 class="truncate text-lg/tight font-black">
      {name}{#if shownName}<span class="mx-1 text-muted" aria-hidden="true">·</span>{costume ||
          text().t("model.costume.base")}{/if}
    </h2>
    {#if data.subject.kind === "card"}
      <p class="text-xs text-muted">{text().f("model.cardNote", { name })}</p>
    {/if}
  </header>

  <Segmented
    label={text().t("model.kind")}
    options={kindOptions}
    value={kind}
    onchange={chooseKind}
  />

  <div class="grid gap-4 @4xl:grid-cols-[13rem_minmax(0,1fr)_18rem] @4xl:items-start">
    <!-- The stages -->
    <section
      class="flex min-w-0 flex-col gap-2 @4xl:col-start-2 @4xl:row-start-1"
      aria-label={text().t("model.stage")}
    >
      <div class={["grid gap-2", kind === "both" && "grid-cols-2"]}>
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
      <p class="hidden text-xs text-muted lg:block">{text().t("model.hint.desktop")}</p>
      <p class="text-xs text-muted lg:hidden">{text().t("model.hint.touch")}</p>
    </section>

    <!-- Motions and expressions -->
    <section class="flex min-w-0 flex-col gap-3 @4xl:col-start-1 @4xl:row-start-1">
      {#if kind === "chibi"}
        {@render motionPicker(chibi, text().t("model.motion"), playChibiMotion)}
      {:else}
        {@render motionPicker(
          live2d,
          text().t(kind === "both" ? "model.motion.live2d" : "model.motion"),
          playLive2dMotion
        )}
      {/if}
      <div class={["flex flex-col gap-1.5", kind === "chibi" && "opacity-50"]}>
        <h3 class="tick-heading text-[15px] font-black">
          {text().t("model.expression")}{#if kind === "both"}<span
              class="ml-1.5 text-xs font-bold text-muted"
              >{text().t("model.expression.live2dOnly")}</span
            >{/if}
        </h3>
        {#if kind === "chibi"}
          <p class="text-xs text-muted">{text().t("model.expression.chibi")}</p>
        {:else if live2d.stage && live2d.stage.expressions.length > 0}
          <div class={[listClass, kind === "both" ? "@4xl:max-h-[20vh]" : "@4xl:max-h-[30vh]"]}>
            {#each live2d.stage.expressions as item (item)}
              <Chip
                pressed={live2d.expression === item}
                onclick={() => playExpression(item)}
                class="font-mono text-xs">{item}</Chip
              >
            {/each}
          </div>
        {:else}
          <p class="text-xs text-muted">
            {text().t(live2d.status === "ready" ? "model.none" : "model.loading")}
          </p>
        {/if}
      </div>
      {#if kind === "both"}
        {@render motionPicker(chibi, text().t("model.motion.chibi"), playChibiMotion)}
      {/if}
    </section>

    <!-- Costume, background, view, save -->
    <section class="flex min-w-0 flex-col gap-4 @4xl:col-start-3 @4xl:row-start-1">
      <div class="flex flex-col gap-1.5">
        <h3 class="tick-heading text-[15px] font-black">{text().t("model.costume")}</h3>
        {#if kind !== "chibi" ? models.length > 0 : data.chibis.length > 0}
          <ul class="flex max-h-72 flex-col gap-px overflow-y-auto border border-line bg-line">
            {#if kind !== "chibi"}
              {#each models as model (model.modelBase)}
                {@const chosen = model.modelBase === live2dItem?.modelBase}
                <li>
                  <button
                    type="button"
                    class={[
                      rowClass,
                      chosen ? "border-l-3 border-hi bg-surf" : "bg-surf hover:text-hi"
                    ]}
                    aria-pressed={chosen}
                    onclick={() => chooseCostume(model.modelBase)}
                  >
                    <span class="text-sm font-bold"
                      >{costumeLabel(model.modelBase) || text().t("model.costume.base")}</span
                    >
                    <span class="truncate font-mono text-xs text-muted">{model.modelName}</span>
                  </button>
                </li>
              {/each}
            {:else}
              {#each data.chibis as item (item.name)}
                {@const chosen = item.name === chibiTarget}
                <li>
                  <button
                    type="button"
                    class={[
                      rowClass,
                      chosen ? "border-l-3 border-hi bg-surf" : "bg-surf hover:text-hi"
                    ]}
                    aria-pressed={chosen}
                    onclick={() => chooseCostume(item.name)}
                  >
                    <span class="text-sm font-bold"
                      >{costumeLabel(item.name) || text().t("model.costume.base")}</span
                    >
                    <span class="truncate font-mono text-xs text-muted">{item.name}</span>
                  </button>
                </li>
              {/each}
            {/if}
          </ul>
          {#if kind === "both"}
            <p class="text-xs text-muted">{text().t("model.costume.both")}</p>
          {/if}
        {:else if list === null && !listFailed && kind !== "chibi"}
          <p class="text-xs text-muted">{text().t("model.loading")}</p>
        {:else}
          <p class="text-xs text-muted">
            {text().t(kind === "chibi" ? "model.noChibi" : "model.noLive2d")}
          </p>
        {/if}
      </div>

      <div class="flex flex-col gap-1.5">
        <h3 class="tick-heading text-[15px] font-black">{text().t("model.background")}</h3>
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
      </div>

      <div class="flex flex-col gap-1.5">
        <h3 class="tick-heading text-[15px] font-black">{text().t("model.view")}</h3>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="press min-h-11 min-w-11 border border-line2 font-bold hover:text-hi disabled:opacity-40"
            aria-label={text().t("model.zoomOut")}
            disabled={zoom <= MIN_ZOOM}
            onclick={() => zoomBy(1 / 1.25)}>−</button
          >
          <span class="min-w-16 text-center font-mono text-sm">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            class="press min-h-11 min-w-11 border border-line2 font-bold hover:text-hi disabled:opacity-40"
            aria-label={text().t("model.zoomIn")}
            disabled={zoom >= MAX_ZOOM}
            onclick={() => zoomBy(1.25)}>+</button
          >
          <Chip onclick={resetView}>{text().t("model.reset")}</Chip>
        </div>
      </div>

      <div class="flex flex-col gap-2">
        <button
          type="button"
          class="chamfer press flex min-h-11 items-center justify-center gap-2 bg-brand px-3 text-sm font-bold text-brand-fg disabled:opacity-50"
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
        <Chip onclick={copyLink} class="justify-center">
          <Icon icon={contentCopy} size={16} />{text().t(
            copied ? "model.copied" : "model.copyLink"
          )}
        </Chip>
      </div>
    </section>
  </div>
</div>
