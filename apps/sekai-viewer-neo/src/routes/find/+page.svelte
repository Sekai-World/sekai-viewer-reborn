<script lang="ts">
  import FindView from "#lib/views/find/FindView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<FindView {data} />
