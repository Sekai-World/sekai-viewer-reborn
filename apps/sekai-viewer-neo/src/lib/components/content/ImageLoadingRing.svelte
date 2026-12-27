<script lang="ts">
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
</script>

<span
  use:pauseOffscreen
  aria-hidden="true"
  class="char-busy pointer-events-none absolute inset-0 m-auto size-4 rounded-full border-2 border-line2 border-t-hi border-r-hi"
></span>
