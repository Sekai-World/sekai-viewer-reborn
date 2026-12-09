<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, untrack } from "svelte";
  import "#lib/icons/mdi.js";
  import { isOnboardingMotionReduced } from "#lib/onboarding.js";

  let {
    open,
    title,
    message,
    startLabel,
    laterLabel,
    closeLabel,
    onStart,
    onDismiss
  }: {
    open: boolean;
    title: string;
    message: string;
    startLabel: string;
    laterLabel: string;
    closeLabel: string;
    onStart: () => void;
    onDismiss: () => void;
  } = $props();

  const EXIT_DURATION_MS = 180;
  const instanceId = $props.id();
  let rendered = $state(false);
  let leaving = $state(false);
  let exitTimer: ReturnType<typeof setTimeout> | undefined;

  // Keep the card mounted while it slides out, unless motion is reduced.
  $effect(() => {
    const visible = open;
    untrack(() => {
      clearTimeout(exitTimer);
      if (visible) {
        rendered = true;
        leaving = false;
      } else if (rendered) {
        if (isOnboardingMotionReduced()) {
          rendered = false;
          leaving = false;
          return;
        }
        leaving = true;
        exitTimer = setTimeout(() => {
          rendered = false;
          leaving = false;
        }, EXIT_DURATION_MS);
      }
    });
  });

  onDestroy(() => clearTimeout(exitTimer));
</script>

<!-- Always mounted so the invitation is announced when it appears; it holds only the
     text, and the card with its buttons stays outside the live region. -->
<div class="sr-only" aria-live="polite">
  {#if open}
    <span>{title}</span>
    <span>{message}</span>
  {/if}
</div>

{#if rendered}
  <section
    class="onboarding-invitation card card-border border-(--archive-border-default) bg-(--archive-surface-overlay) text-(--archive-text-default) shadow-md"
    class:onboarding-invitation-leaving={leaving}
    aria-labelledby={`${instanceId}-title`}
    aria-describedby={`${instanceId}-message`}
    inert={leaving}
  >
    <!-- Narrow screens: one compact row (text, Start, close); the close button is the
         "later" choice. From 64rem: text and close, then Maybe later and Start. -->
    <div class="onboarding-invitation-body card-body gap-0 p-3 lg:p-4">
      <div class="onboarding-invitation-text min-w-0">
        <h2 id={`${instanceId}-title`} class="wrap-break-word font-semibold">{title}</h2>
        <p
          id={`${instanceId}-message`}
          class="mt-0.5 wrap-break-word text-sm/5 text-(--archive-text-muted) lg:mt-1"
        >
          {message}
        </p>
      </div>
      <button
        type="button"
        class="onboarding-invitation-close btn btn-ghost btn-square min-h-11 min-w-11 lg:-me-2 lg:-mt-2"
        aria-label={closeLabel}
        onclick={onDismiss}
      >
        <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="onboarding-invitation-later btn btn-ghost hidden min-h-11 min-w-11 px-3 lg:inline-flex"
        onclick={onDismiss}
      >
        {laterLabel}
      </button>
      <button
        type="button"
        class="onboarding-invitation-start btn btn-primary min-h-11 min-w-11 px-4"
        onclick={onStart}
      >
        {startLabel}
      </button>
    </div>
  </section>
{/if}

<style>
  /*
   * Narrow screens: a compact row just above the quick navigation bar, on the same line
   * as the back-to-top button (3rem wide, 1.25rem from the right) and always clear of it,
   * so neither moves when that button appears.
   * Wide screens (no bar): bottom inline-end, beside the back-to-top button.
   */
  .onboarding-invitation {
    position: fixed;
    right: calc(1.25rem + 3rem + 0.75rem);
    bottom: calc(
      var(--content-site-quick-nav-bottom) + var(--content-site-quick-nav-height) + 0.75rem
    );
    left: max(0.75rem, env(safe-area-inset-left, 0px));
    z-index: 35;
    max-width: 22rem;
    animation: onboarding-invitation-in 180ms cubic-bezier(0.22, 1, 0.36, 1);
    transition:
      opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .onboarding-invitation-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    grid-template-areas: "text start close";
    align-items: center;
    column-gap: 0.5rem;
  }

  .onboarding-invitation-text {
    grid-area: text;
  }

  .onboarding-invitation-close {
    grid-area: close;
  }

  .onboarding-invitation-later {
    grid-area: later;
  }

  .onboarding-invitation-start {
    grid-area: start;
  }

  @media (min-width: 64rem) {
    .onboarding-invitation {
      right: calc(1.25rem + 3rem + 0.75rem + env(safe-area-inset-right, 0px));
      bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
      left: auto;
      width: 22rem;
    }

    .onboarding-invitation-body {
      grid-template-columns: minmax(0, 1fr) auto auto;
      grid-template-areas:
        "text text close"
        ". later start";
      align-items: start;
      row-gap: 0.75rem;
    }

    .onboarding-invitation-close {
      justify-self: end;
    }

    /* The back-to-top button stays on the right, so RTL can use the inline-end corner. */
    :global([dir="rtl"]) .onboarding-invitation {
      right: auto;
      left: max(1.25rem, env(safe-area-inset-left, 0px));
    }
  }

  .onboarding-invitation-leaving {
    opacity: 0;
    transform: translateY(0.75rem);
  }

  @keyframes onboarding-invitation-in {
    from {
      opacity: 0;
      transform: translateY(0.75rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .onboarding-invitation {
      animation: none;
      transition: none;
    }
  }

  :global(:root[data-low-motion]) .onboarding-invitation {
    animation: none;
    transition: none;
  }
</style>
