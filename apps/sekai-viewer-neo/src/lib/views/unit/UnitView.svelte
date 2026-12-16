<script lang="ts">
  // A unit: its profile, its members (each opens the character) and its newest songs, with
  // the Library's song list of the unit.
  import { unitColorByCode } from "@platform/sekai-domain";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { UnitData } from "#lib/server/loaders/units.js";
  import SongRowView from "../library/SongRowView.svelte";
  import { useView } from "../view-context.js";

  let { data }: { data: UnitData } = $props();
  const text = useText();
  const view = useView();

  const profile = $derived(data.profile);
  const color = $derived(profile.color ?? unitColorByCode[profile.unit]);
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: profile.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero {color} class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <div class="relative flex flex-col gap-2 p-4 pb-8 lg:p-5 lg:pb-8">
      <h2 class="flex items-center gap-2 text-xl/tight font-black">
        <span class="h-6 w-1.5 shrink-0" style:background={color} aria-hidden="true"></span>
        {profile.name}
      </h2>
      {#if profile.sentence}
        <p class="text-sm text-pretty whitespace-pre-line">{profile.sentence}</p>
      {/if}
    </div>
  </Hero>

  <Section title={text().t("unitPage.members")}>
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
      {#each data.members as id (id)}
        <li>
          <a
            href={`/characters?c=${id}`}
            class="flex flex-col items-center gap-1.5 text-center text-xs font-bold hover:text-hi"
          >
            <CharAvatar {id} size={56} />
            {characterName(text(), id)}
          </a>
        </li>
      {/each}
    </ul>
  </Section>

  {#if data.songs.length > 0}
    <Section title={text().t("unitPage.songs")} meta={formatNumber(data.songTotal, text().locale)}>
      <ul class="grid grid-cols-1 gap-px border border-line bg-line">
        {#each data.songs as song (song.id)}
          <li><SongRowView {song} region={data.region} value="date" /></li>
        {/each}
      </ul>
      <a
        href={`/library?cat=songs&unit=${profile.unit}`}
        class="self-start text-sm font-bold text-hi hover:underline"
        >{text().t("unitPage.allSongs")}</a
      >
    </Section>
  {/if}
</article>
