<script lang="ts">
  // Special thanks (DESIGN.md › Support): the top level's people, in a framed block on
  // /support, a one-line strip on top of Now (a tap anywhere on it leads to /support) and a panel
  // in Settings' Support card. Without any, nothing.
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { TOP_LEVEL, type Supporter } from "#lib/supporters.js";
  import { siteIcons } from "./site-icons.js";
  import { siteName } from "./site-name.js";
  import SupporterAvatar from "./SupporterAvatar.svelte";
  import SupporterBadge from "./SupporterBadge.svelte";
  import SupporterName from "./SupporterName.svelte";

  let { place, people }: { place: "support" | "now" | "settings"; people: readonly Supporter[] } =
    $props();
  const text = useText();
  let link = $state<HTMLAnchorElement>();

  const frame = "border-2 border-(--supporter-4) bg-surf text-fg";
</script>

{#snippet heading(size: string, badge: number)}
  <div class="flex items-center gap-2">
    <SupporterBadge level={TOP_LEVEL} size={badge} decorative />
    <svelte:element
      this={place === "support" ? "h4" : "h3"}
      class={["min-w-0 flex-1 font-black", size]}>{text().t("support.thanks")}</svelte:element
    >
  </div>
{/snippet}

{#if people.length > 0}
  {#if place === "settings"}
    <div class="flex basis-full flex-col gap-2.5 bg-surf p-3 text-fg">
      {@render heading("text-sm", 20)}
      <ul class="flex flex-wrap gap-x-4 gap-y-2.5">
        {#each people as person, index (index)}
          <li class="flex min-w-0 items-center gap-2 text-[13px] font-extrabold">
            <SupporterAvatar avatar={person.avatar} level={person.level} class="size-7" />
            <SupporterName {person} />
          </li>
        {/each}
      </ul>
    </div>
  {:else if place === "now"}
    <div class={[frame, "relative flex items-center gap-3 px-3 hover:text-hi lg:gap-5 lg:px-4"]}>
      <h3 class="flex shrink-0 items-center gap-2 text-[15px] font-black">
        <SupporterBadge level={TOP_LEVEL} size={21} decorative />
        <!-- Stretched over the strip, except the row of people, which scrolls sideways. -->
        <a
          bind:this={link}
          href="/support"
          class="after:absolute after:inset-0 after:z-10 after:content-['']"
          >{text().t("support.thanks")}</a
        >
      </h3>
      <!-- A tap on the row follows the link too; the keyboard has the link itself. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <ul
        class="no-scrollbar relative z-20 flex min-w-0 flex-1 cursor-pointer gap-5 overflow-x-auto px-1 py-3"
        onclick={() => link?.click()}
      >
        {#each people as person, index (index)}
          <li class="flex shrink-0 items-center gap-3 text-sm font-extrabold whitespace-nowrap">
            <SupporterAvatar avatar={person.avatar} level={person.level} class="size-10" ring />
            <SupporterName {person} />
          </li>
        {/each}
      </ul>
      <span class="text-muted" aria-hidden="true">›</span>
    </div>
  {:else}
    <div class={["lanes flex flex-col gap-4.5 p-4 lg:px-6 lg:pt-5 lg:pb-6", frame]}>
      {@render heading("text-xl leading-[1.3]", 26)}
      {#if people.length === 1}
        <ul class="p-1">
          <li class="flex items-center gap-5 text-[22px] leading-tight font-black">
            <SupporterAvatar
              avatar={people[0].avatar}
              level={people[0].level}
              class="size-22"
              ring
            />
            <SupporterName person={people[0]} size={16} />
          </li>
        </ul>
      {:else}
        <ul class="grid grid-cols-3 gap-x-3 gap-y-5 pt-1 lg:grid-cols-5">
          {#each people as person, index (index)}
            <li class="relative flex min-w-0 flex-col items-center gap-2.5 text-center">
              <span class="relative">
                <SupporterAvatar avatar={person.avatar} level={person.level} class="size-18" ring />
                <span class="absolute -right-2 -bottom-1 flex gap-0.5">
                  {#each person.sites as site (site)}
                    <span
                      class="grid size-6 place-items-center rounded-full bg-surf text-fg shadow-[0_0_0_1px_var(--line2)]"
                      ><Icon icon={siteIcons[site]} size={15} /></span
                    >
                  {/each}
                </span>
              </span>
              <span class="line-clamp-2 max-w-full text-sm font-extrabold wrap-anywhere"
                >{person.name}<span class="sr-only">
                  ({person.sites.map((site) => siteName(site, text())).join(", ")})</span
                ></span
              >
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
{/if}
