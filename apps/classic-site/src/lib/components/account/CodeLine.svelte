<script lang="ts">
  // A supporter code just made, with the button that copies it: it cannot be read again.
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  let { code }: { code: string } = $props();
  const text = getClassicText();
  const id = $props.id();

  let copied = $state<"no" | "yes" | "failed">("no");
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      copied = "yes";
    } catch {
      copied = "failed";
    }
  };
</script>

<div class="flex items-center gap-3">
  <span {id} class="min-w-0 flex-1 font-mono text-base font-bold break-all select-all">{code}</span>
  <button
    type="button"
    class="cv-button cv-button--primary min-h-11"
    data-copy
    aria-describedby={id}
    onclick={copy}
    ><span aria-live="polite"
      >{text.t(
        copied === "yes"
          ? "support.copied"
          : copied === "no"
            ? "support.copy"
            : "support.copyFailed"
      )}</span
    ></button
  >
</div>
