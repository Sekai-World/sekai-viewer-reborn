<script lang="ts">
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { DetailData } from "./detail-data.js";

  let { model }: { model: DetailData } = $props();
  const text = useText();
  const id = $props.id();

  // Only a new entity resets the disclosure. A new selection replaces the values in place.
  const entity = $derived(model.key);
  type View = "closed" | "fields" | "json";
  let panel = $derived<{ key: string; view: View }>({ key: entity, view: "closed" });
  const open = $derived(panel.view !== "closed");
  const showJson = $derived(panel.view === "json");
  type Attempt = { field: string; result: "share.copied" | "share.copyFailed" | null };
  let feedback = $derived<{ model: DetailData; attempt: Attempt | null }>({ model, attempt: null });

  function show(view: View) {
    panel = { key: entity, view };
    feedback = { model, attempt: null };
  }

  async function copy(field: string, value: string) {
    const attempt: Attempt = { field, result: null };
    feedback = { model, attempt };
    let result: Attempt["result"];
    try {
      await navigator.clipboard.writeText(value);
      result = "share.copied";
    } catch {
      result = "share.copyFailed";
    }
    // A later click, a selection change or closing the panel supersedes this write.
    if (feedback.attempt === attempt) feedback = { model, attempt: { field, result } };
  }
</script>

{#snippet copyButton(field: string, value: string)}
  {@const attempt = feedback.attempt?.field === field ? feedback.attempt : null}
  <div class="flex flex-col items-end gap-0.5">
    <Button
      size="sm"
      class="min-w-11"
      aria-label={text().f("content.data.copy", { field })}
      busy={attempt?.result === null}
      onclick={() => copy(field, value)}>{text().t("share.copy")}</Button
    >
    <span role="status" class="max-w-28 text-right text-xs wrap-anywhere text-muted"
      >{attempt?.result ? text().t(attempt.result) : ""}</span
    >
  </div>
{/snippet}

<div class="min-w-0 text-sm">
  <Button
    size="lg"
    aria-expanded={open}
    aria-controls={id}
    onclick={() => show(open ? "closed" : "fields")}
  >
    {text().t("content.data.title")}
    <span aria-hidden="true" class={open ? "rotate-180" : ""}>▾</span>
  </Button>
  <div {id} hidden={!open}>
    {#if open}
      <p class="mt-2 text-xs text-muted">{text().t("content.data.note")}</p>
      <dl class="my-2 grid gap-px border border-line bg-line">
        {#each model.fields as { name, value } (name)}
          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 bg-surf px-3 py-1.5">
            <dt class="font-mono text-xs wrap-anywhere text-muted">{name}</dt>
            <dd class="contents">
              <code class="wrap-anywhere whitespace-pre-wrap select-text">{value}</code>
              <div class="col-start-2 row-span-2 row-start-1">
                {@render copyButton(name, String(value))}
              </div>
            </dd>
          </div>
        {/each}
      </dl>
      <div class="flex flex-wrap items-start gap-2">
        <Button
          size="sm"
          aria-expanded={showJson}
          aria-controls={showJson ? `${id}-json` : undefined}
          onclick={() => show(showJson ? "fields" : "json")}
        >
          {text().t("content.data.json")}
          <span aria-hidden="true" class={showJson ? "rotate-180" : ""}>▾</span>
        </Button>
        {#if showJson}
          {@const json = model.json()}
          {@render copyButton("JSON", json)}
          <!-- Keyboard users need focus here to scroll the JSON in both directions. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <pre
            id="{id}-json"
            role="region"
            aria-label={text().t("content.data.json")}
            tabindex="0"
            class="max-h-[min(45dvh,28rem)] w-full min-w-0 overflow-auto border border-line bg-surf p-3 text-xs select-text"><code
              >{json}</code
            ></pre>
        {/if}
      </div>
    {/if}
  </div>
</div>
