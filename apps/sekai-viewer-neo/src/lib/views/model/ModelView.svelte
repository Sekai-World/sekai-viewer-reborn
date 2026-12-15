<script lang="ts">
  // The model viewer (spec III.8): a character's Live2D model or chibi, with its motions,
  // expressions and costumes. The view (kind, costume, motion, expression, background) lives in
  // the URL query, so a copied link opens the same picture.
  import contentCopy from "@iconify-icons/mdi/content-copy";
  import download from "@iconify-icons/mdi/download";
  import refresh from "@iconify-icons/mdi/refresh";
  import { onMount, untrack } from "svelte";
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
    loadChibiStage,
    loadLive2dStage,
    MAX_ZOOM,
    MIN_ZOOM,
    type ModelStage,
    type ModelView
  } from "./model-runtime.js";

  let { data }: { data: ModelData } = $props();
  const text = useText();
  const view = useView();

  type Kind = "live2d" | "chibi";
  type Background = "default" | "transparent" | "white";

  const params = $derived(view.url().searchParams);
  const kind = $derived<Kind>(params.get("kind") === "chibi" ? "chibi" : "live2d");
  const background = $derived<Background>(
    params.get("bg") === "transparent" || params.get("bg") === "white"
      ? (params.get("bg") as Background)
      : "default"
  );
  const name = $derived(characterName(text(), data.subject.characterId));

  // ---- the costume lists ----

  let list = $state<Live2dListItem[] | null>(null);
  let listFailed = $state(false);
  const models = $derived(list === null ? [] : characterModels(list, data.subject.characterId));
  const supportUnit = $derived(data.subject.kind === "card" ? data.subject.supportUnit : null);
  const live2dModel = $derived(
    models.find((model) => kind === "live2d" && model.modelBase === params.get("costume")) ??
      defaultModel(models, supportUnit)
  );
  const chibiName = $derived(
    data.chibis.find((chibi) => kind === "chibi" && chibi.name === params.get("costume"))?.name ??
      data.chibis.find((chibi) => chibi.live2d === live2dModel?.modelBase)?.name ??
      data.chibis[0]?.name ??
      null
  );
  /** The model on stage: its kind and asset name. */
  const target = $derived(
    kind === "live2d"
      ? live2dModel
        ? { kind, name: live2dModel.modelBase, item: live2dModel }
        : null
      : chibiName
        ? { kind, name: chibiName, item: null }
        : null
  );
  const costume = $derived(target ? costumeLabel(target.name) : "");
  /** Changes only when another model goes on stage, not when a motion is chosen. */
  const targetKey = $derived(target ? `${target.kind}:${target.name}` : null);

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

  // ---- the stage ----

  let host = $state<HTMLElement>();
  let stage = $state.raw<ModelStage | null>(null);
  let status = $state<"idle" | "loading" | "ready" | "failed">("idle");
  let attempt = $state(0);
  let motion = $state<string | null>(null);
  let expression = $state<string | null>(null);
  let modelView = $state<ModelView>(initialView);

  $effect(() => {
    const element = host;
    const key = targetKey;
    void attempt;
    const current = untrack(() => target);
    if (!element || key === null || !current) return;
    const controller = new AbortController();
    let loaded: ModelStage | null = null;
    status = "loading";
    stage = null;
    motion = null;
    expression = null;
    modelView = initialView;
    const load =
      current.kind === "live2d" && current.item
        ? loadLive2dStage(element, current.item, controller.signal)
        : loadChibiStage(element, current.name, controller.signal);
    load
      .then((ready) => {
        if (controller.signal.aborted) {
          ready.destroy();
          return;
        }
        loaded = ready;
        stage = ready;
        status = "ready";
        untrack(() => applyFromUrl(ready, current.kind));
      })
      .catch(() => {
        if (!controller.signal.aborted) status = "failed";
      });
    return () => {
      controller.abort();
      loaded?.destroy();
      stage = null;
    };
  });

  /** Plays the motion and expression the URL names (a chibi falls back to its default pose). */
  const applyFromUrl = (ready: ModelStage, current: Kind): void => {
    const wantedMotion = params.get("motion");
    motion =
      wantedMotion && ready.motions.includes(wantedMotion)
        ? wantedMotion
        : current === "chibi"
          ? defaultChibiAnimation(ready.motions) || null
          : defaultLive2dMotion(ready.motions);
    if (motion) ready.playMotion(motion);
    const wantedExpression = params.get("expression");
    expression =
      wantedExpression && ready.expressions.includes(wantedExpression) ? wantedExpression : null;
    if (expression) ready.playExpression(expression);
  };

  $effect(() => {
    const element = host;
    const ready = stage;
    if (!element || !ready) return;
    const observer = new ResizeObserver(() => ready.resize());
    observer.observe(element);
    return () => observer.disconnect();
  });

  $effect(() => {
    stage?.setView(modelView);
  });

  // ---- choices, all kept in the URL ----

  const setParams = (values: Record<string, string | null>): void => {
    let url = view.url();
    for (const [key, value] of Object.entries(values))
      url = new URL(withParam(url, key, value), url);
    view.setUrl(`${url.pathname}${url.search}`);
  };

  const chooseKind = (next: Kind): void =>
    setParams({
      kind: next === "live2d" ? null : next,
      costume: null,
      motion: null,
      expression: null
    });

  const chooseCostume = (next: string): void =>
    setParams({ costume: next, motion: null, expression: null });

  const playMotion = (next: string): void => {
    motion = next;
    stage?.playMotion(next);
    setParams({ motion: next });
  };

  const playExpression = (next: string): void => {
    expression = next;
    stage?.playExpression(next);
    setParams({ expression: next });
  };

  // ---- moving the model: drag, wheel, double-click ----

  let drag: { x: number; y: number; from: ModelView } | null = null;
  const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const zoomBy = (factor: number): void => {
    modelView = { ...modelView, zoom: clampZoom(modelView.zoom * factor) };
  };
  const onpointerdown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, from: modelView };
  };
  const onpointermove = (event: PointerEvent): void => {
    if (!drag) return;
    modelView = {
      ...drag.from,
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

  const save = async (): Promise<void> => {
    if (!stage || !target) return;
    saveFailed = false;
    const color =
      background === "transparent"
        ? null
        : background === "white"
          ? "#ffffff"
          : getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || null;
    const blob = await stage.snapshot(color);
    if (!blob) {
      saveFailed = true;
      return;
    }
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `${target.name}${motion ? `_${motion}` : ""}.png`;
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

  const stageBackground = $derived(
    background === "white"
      ? "bg-white"
      : background === "transparent"
        ? "bg-[repeating-conic-gradient(var(--line)_0_25%,var(--surf)_0_50%)] bg-size-[20px_20px]"
        : "lanes bg-bg"
  );
  const rowClass = "flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left";
</script>

<svelte:head>
  {#if view.mode === "page"}<title
      >{text().f("page.title", { page: `${name} · ${text().t("layer.model")}` })}</title
    >{/if}
</svelte:head>

<div class="@container flex flex-col gap-4 p-4">
  <header class="flex flex-col gap-0.5">
    {#if data.subject.kind === "card"}
      <p class="truncate text-xs text-muted">{data.subject.title}</p>
    {/if}
    <h2 class="truncate text-lg/tight font-black">
      {name}{#if target}<span class="mx-1 text-muted" aria-hidden="true">·</span>{costume ||
          text().t("model.costume.base")}{/if}
    </h2>
    {#if data.subject.kind === "card"}
      <p class="text-xs text-muted">{text().f("model.cardNote", { name })}</p>
    {/if}
  </header>

  <Segmented
    label={text().t("model.kind")}
    options={[
      { value: "live2d", label: text().t("model.kind.live2d") },
      { value: "chibi", label: text().t("model.kind.chibi") }
    ]}
    value={kind}
    onchange={chooseKind}
  />

  <div class="grid gap-4 @4xl:grid-cols-[13rem_minmax(0,1fr)_18rem] @4xl:items-start">
    <!-- The stage -->
    <section
      class="flex min-w-0 flex-col gap-2 @4xl:col-start-2 @4xl:row-start-1"
      aria-label={text().t("model.stage")}
    >
      <div
        class={[
          "relative h-[min(60vh,32rem)] touch-none overflow-hidden border border-line select-none @4xl:h-[min(70vh,40rem)]",
          stageBackground
        ]}
        role="img"
        aria-label={target ? `${name} · ${costume || text().t("model.costume.base")}` : name}
        {onpointerdown}
        {onpointermove}
        {onpointerup}
        onpointercancel={onpointerup}
        {onwheel}
        ondblclick={() => (modelView = initialView)}
      >
        <div bind:this={host} class="absolute inset-0"></div>
        {#if listFailed || status === "failed"}
          <div
            class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
          >
            <p class="text-sm font-bold">{text().t("model.failed")}</p>
            <Chip
              onclick={() => {
                if (listFailed) loadList();
                else attempt += 1;
              }}><Icon icon={refresh} size={16} />{text().t("model.retry")}</Chip
            >
          </div>
        {:else if list !== null && !target}
          <p
            class="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted"
          >
            {text().t(kind === "chibi" ? "model.noChibi" : "model.noLive2d")}
          </p>
        {:else if status !== "ready"}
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
          motion: motion ?? "—",
          expression: kind === "chibi" ? "—" : (expression ?? "—")
        })}
      </p>
      <p class="hidden text-xs text-muted lg:block">{text().t("model.hint.desktop")}</p>
      <p class="text-xs text-muted lg:hidden">{text().t("model.hint.touch")}</p>
    </section>

    <!-- Motions and expressions -->
    <section class="flex min-w-0 flex-col gap-3 @4xl:col-start-1 @4xl:row-start-1">
      <div class="flex flex-col gap-1.5">
        <h3 class="tick-heading text-[15px] font-black">{text().t("model.motion")}</h3>
        {#if stage && stage.motions.length > 0}
          <div
            class="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 @4xl:max-h-[40vh] @4xl:flex-col @4xl:overflow-x-visible @4xl:overflow-y-auto"
          >
            {#each stage.motions as item (item)}
              <Chip
                pressed={motion === item}
                onclick={() => playMotion(item)}
                class="font-mono text-xs">{item}</Chip
              >
            {/each}
          </div>
        {:else}
          <p class="text-xs text-muted">
            {text().t(status === "ready" ? "model.none" : "model.loading")}
          </p>
        {/if}
      </div>
      <div class={["flex flex-col gap-1.5", kind === "chibi" && "opacity-50"]}>
        <h3 class="tick-heading text-[15px] font-black">{text().t("model.expression")}</h3>
        {#if kind === "chibi"}
          <p class="text-xs text-muted">{text().t("model.expression.chibi")}</p>
        {:else if stage && stage.expressions.length > 0}
          <div
            class="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 @4xl:max-h-[30vh] @4xl:flex-col @4xl:overflow-x-visible @4xl:overflow-y-auto"
          >
            {#each stage.expressions as item (item)}
              <Chip
                pressed={expression === item}
                onclick={() => playExpression(item)}
                class="font-mono text-xs">{item}</Chip
              >
            {/each}
          </div>
        {:else}
          <p class="text-xs text-muted">
            {text().t(status === "ready" ? "model.none" : "model.loading")}
          </p>
        {/if}
      </div>
    </section>

    <!-- Costume, background, view, save -->
    <section class="flex min-w-0 flex-col gap-4 @4xl:col-start-3 @4xl:row-start-1">
      <div class="flex flex-col gap-1.5">
        <h3 class="tick-heading text-[15px] font-black">{text().t("model.costume")}</h3>
        {#if kind === "live2d" ? models.length > 0 : data.chibis.length > 0}
          <ul class="flex max-h-72 flex-col gap-px overflow-y-auto border border-line bg-line">
            {#if kind === "live2d"}
              {#each models as model (model.modelBase)}
                {@const chosen = model.modelBase === target?.name}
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
              {#each data.chibis as chibi (chibi.name)}
                {@const chosen = chibi.name === target?.name}
                <li>
                  <button
                    type="button"
                    class={[
                      rowClass,
                      chosen ? "border-l-3 border-hi bg-surf" : "bg-surf hover:text-hi"
                    ]}
                    aria-pressed={chosen}
                    onclick={() => chooseCostume(chibi.name)}
                  >
                    <span class="text-sm font-bold"
                      >{costumeLabel(chibi.name) || text().t("model.costume.base")}</span
                    >
                    <span class="truncate font-mono text-xs text-muted">{chibi.name}</span>
                  </button>
                </li>
              {/each}
            {/if}
          </ul>
        {:else if list === null && !listFailed && kind === "live2d"}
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
            disabled={modelView.zoom <= MIN_ZOOM}
            onclick={() => zoomBy(1 / 1.25)}>−</button
          >
          <span class="min-w-16 text-center font-mono text-sm"
            >{Math.round(modelView.zoom * 100)}%</span
          >
          <button
            type="button"
            class="press min-h-11 min-w-11 border border-line2 font-bold hover:text-hi disabled:opacity-40"
            aria-label={text().t("model.zoomIn")}
            disabled={modelView.zoom >= MAX_ZOOM}
            onclick={() => zoomBy(1.25)}>+</button
          >
          <Chip onclick={() => (modelView = initialView)}>{text().t("model.reset")}</Chip>
        </div>
      </div>

      <div class="flex flex-col gap-2">
        <button
          type="button"
          class="chamfer press flex min-h-11 items-center justify-center gap-2 bg-brand px-3 text-sm font-bold text-brand-fg disabled:opacity-50"
          disabled={status !== "ready"}
          onclick={save}
        >
          <Icon icon={download} size={18} />{text().t("model.save")}
        </button>
        {#if saveFailed}<p class="text-xs text-muted" role="status">
            {text().t("model.saveFailed")}
          </p>{/if}
        <Chip onclick={copyLink} class="justify-center">
          <Icon icon={contentCopy} size={16} />{text().t(
            copied ? "model.copied" : "model.copyLink"
          )}
        </Chip>
        <p class="text-xs text-muted">{text().t("model.copyLinkHint")}</p>
      </div>
    </section>
  </div>
</div>
