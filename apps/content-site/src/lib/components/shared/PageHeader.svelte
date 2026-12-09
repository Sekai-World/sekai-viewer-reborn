<script lang="ts">
  import type { Snippet } from "svelte";
  import Breadcrumbs, { type BreadcrumbItem } from "#lib/components/shared/Breadcrumbs.svelte";

  let {
    breadcrumbs,
    breadcrumbClass = "",
    actions
  }: {
    breadcrumbs: BreadcrumbItem[];
    breadcrumbClass?: string;
    actions?: Snippet;
  } = $props();
</script>

<!-- Below md the actions share the breadcrumbs' row at its inline end when both fit, and
     wrap under them (still at the end) when the breadcrumbs are too long. -->
<div class="flex flex-wrap items-center justify-between gap-3 md:flex-nowrap md:items-start">
  <Breadcrumbs items={breadcrumbs} class={breadcrumbClass} />
  {#if actions}
    <div class="page-header-actions ms-auto flex flex-wrap items-center gap-1.5 md:justify-end">
      {@render actions()}
    </div>
  {/if}
</div>
