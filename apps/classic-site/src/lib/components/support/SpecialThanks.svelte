<script lang="ts">
  import { onMount } from "svelte";
  import {
    AVATAR_ID,
    topSupporters,
    type SupporterList,
    type OneOffSupporter
  } from "@platform/sekai-domain/account/supporters";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { withBase } from "#classic/paths.js";

  let { full = false }: { full?: boolean } = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  let list = $state.raw<SupporterList | null>(null);
  const top = $derived(topSupporters(list));
  const levels = [3, 2, 1] as const;
  function avatarUrl(path: string | null) {
    const id = path?.match(/^\/api\/supporters\/avatars\/([^/]+)$/)?.[1];
    return id && AVATAR_ID.test(id) ? withBase(`/api/supporters/avatars/${id}`) : null;
  }
  onMount(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(withBase("/api/supporters"), { signal: controller.signal });
        if (!response.ok) return;
        const data: SupporterList | null = await response.json();
        if (Array.isArray(data?.members) && Array.isArray(data?.tips)) list = data;
      } catch {
        // The public list is optional; the donation and account controls remain usable.
      }
    }
    void load();
    return () => controller.abort();
  });
</script>

{#snippet people(
  label: string,
  entries: readonly (OneOffSupporter & { avatar?: string | null })[],
  featured = false
)}
  {#if entries.length}
    <section class="mb-4">
      <h2 class="cv-page-header cv-subtitle1 cv-bold">{label}</h2>
      <ul
        class={full
          ? "mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
          : "mt-2 flex flex-wrap gap-x-5 gap-y-3"}
      >
        {#each entries as person, index (index)}
          {@const avatar = avatarUrl(person.avatar ?? null)}
          <li class="flex min-w-0 items-center gap-2">
            {#if full}
              <span
                aria-hidden="true"
                class="cv-bold cv-text-secondary relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-current/10"
              >
                {Array.from(person.name)[0]}
                {#if avatar}
                  <img
                    src={avatar}
                    alt=""
                    class="absolute inset-0 size-full object-cover"
                    width="40"
                    height="40"
                    loading="lazy"
                    onerror={(event) => event.currentTarget.setAttribute("hidden", "")}
                  />
                {/if}
              </span>
            {:else if avatar}
              <img
                src={avatar}
                alt=""
                class="rounded-full object-cover"
                width={featured ? 48 : 32}
                height={featured ? 48 : 32}
                loading="lazy"
                onerror={(event) => event.currentTarget.setAttribute("hidden", "")}
              />
            {/if}
            <span class="min-w-0 wrap-anywhere"
              ><bdi class="cv-bold">{person.name}</bdi>
              <span class="cv-caption cv-text-secondary block"
                >{person.sites
                  .map((site) => (site === "afdian" ? t("support.afdian") : site))
                  .join(" · ")}</span
              >
            </span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

{@render people(t("support.thanks"), top, true)}
{#if full && list}
  {#each levels as level (level)}
    {@render people(
      t(`support.tier.${level}`),
      list.members.filter((member) => member.level === level)
    )}
  {/each}
  {@render people(t("support.tips"), list.tips)}
{/if}
