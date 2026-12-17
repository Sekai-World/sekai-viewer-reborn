<script lang="ts" generics="T extends string">
  // A single choice among a few options (WAI-ARIA radio group): Tab enters at the chosen option,
  // arrow keys, Home and End move and choose. The chosen mark slides between options. With
  // `columns`, the options wrap into rows of that many.

  import { hit } from "#lib/motion/hit.js";

  type Option = { readonly value: T; readonly label: string; readonly lang?: string };

  let {
    label,
    options,
    value,
    onchange,
    mono = false,
    columns
  }: {
    label: string;
    options: readonly Option[];
    value: T;
    onchange: (value: T) => void;
    mono?: boolean;
    columns?: number;
  } = $props();

  const perRow = $derived(Math.min(columns ?? options.length, options.length));
  const rows = $derived(Math.ceil(options.length / perRow));

  const buttons: HTMLButtonElement[] = $state([]);
  const index = $derived(
    Math.max(
      0,
      options.findIndex((option) => option.value === value)
    )
  );

  const choose = (next: number): void => {
    const count = options.length;
    const target = ((next % count) + count) % count;
    onchange(options[target].value);
    buttons[target]?.focus();
  };

  const onkeydown = (event: KeyboardEvent): void => {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: options.length - 1
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    choose(moves[event.key]);
  };
</script>

<div
  role="radiogroup"
  aria-label={label}
  tabindex="-1"
  class="relative grid border border-line2"
  style:grid-template-columns={`repeat(${perRow}, minmax(0, 1fr))`}
  {onkeydown}
>
  <span
    class="chamfer pointer-events-none absolute top-0 left-0 bg-brand transition-transform duration-(--dur-layer) ease-(--m-ease-spring)"
    style:width={`${100 / perRow}%`}
    style:height={`${100 / rows}%`}
    style:transform={`translate(${(index % perRow) * 100}%, ${Math.floor(index / perRow) * 100}%)`}
    aria-hidden="true"
  ></span>
  {#each options as option, i (option.value)}
    <button
      bind:this={buttons[i]}
      type="button"
      role="radio"
      aria-checked={i === index}
      tabindex={i === index ? 0 : -1}
      lang={option.lang}
      class={[
        "chamfer press relative min-h-10 px-1 text-[13px] whitespace-nowrap font-bold transition-colors duration-(--dur-quick)",
        mono && "font-mono",
        i === index ? "text-brand-fg" : "text-fg hover:text-hi"
      ]}
      use:hit
      onclick={() => choose(i)}>{option.label}</button
    >
  {/each}
</div>
