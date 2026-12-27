<script lang="ts">
  import type { AnimeStore, RenameSessionStore } from "@anidb-namer/core/stores";
  import { flowResult } from "mobx";
  import path from "pathe";
  import AnimeStep from "./AnimeStep.svelte";
  import FileList from "./FileList.svelte";
  import { fileRows } from "./file-row.ts";
  import FolderDrop from "./FolderDrop.svelte";
  import FolderStep from "./FolderStep.svelte";
  import { fromMobx } from "./from-mobx.ts";
  import RenameBar from "./RenameBar.svelte";

  interface Props {
    animeStore: AnimeStore;
    session: RenameSessionStore;
    pickFolder: () => Promise<string | null>;
    pathForFile: (file: File) => string;
  }
  const { animeStore, session, pickFolder, pathForFile }: Props = $props();

  let busy = $state(false);
  let actionError = $state<string | null>(null);
  /** The row whose episode was typed in last, which offers to carry the change down. */
  let editedIndex = $state<number | null>(null);

  const lookup = fromMobx(() => ({
    status: animeStore.status,
    error: animeStore.error,
    anime: animeStore.anime,
    results: animeStore.searchResults.map((result) => ({ ...result })),
    guessedFrom: animeStore.guessedFrom,
    download: animeStore.download,
    canChooseAgain: animeStore.canChooseAgain,
  }));

  const folder = fromMobx(() => ({
    path: session.folder,
    fileNames: session.folderFiles.map((file) => path.basename(file)),
  }));

  const plan = fromMobx(() => ({
    rows: fileRows(session),
    isCurrent: session.isPlanCurrent,
    hasSeriesFiles: session.seriesEntries.length > 0,
    anyEpisodeFits: session.anyEpisodeFits,
    isExactMatch: session.isExactMatch,
    checkingTargets: session.checkingTargets,
    progress: session.applyProgress,
    result: session.result,
  }));

  const fillDown = $derived.by(() => {
    // Changes whenever an entry does, which a direct call to the store wouldn't notice.
    const { rows } = plan.current;
    const hasEditedRow = editedIndex !== null && editedIndex < rows.length;
    return editedIndex !== null && hasEditedRow ? session.fillDownOptions(editedIndex) : null;
  });

  const isLocked = $derived(busy || plan.current.result !== null);
  const canApply = $derived(plan.current.isExactMatch && !isLocked);

  const hint = $derived.by(() => {
    const { isCurrent, hasSeriesFiles, anyEpisodeFits, result } = plan.current;
    const { path: folderPath, fileNames } = folder.current;
    if (folderPath !== null && fileNames.length === 0) {
      return "There are no video or subtitle files in this folder.";
    }
    if (!isCurrent || result) {
      return null;
    }
    if (!hasSeriesFiles) {
      return "No files here match this anime. You can still check the ones you want and set their episodes.";
    }
    if (!anyEpisodeFits) {
      const episodes = lookup.current.anime?.episodes ?? [];
      const first = episodes[0]?.number;
      const last = episodes.at(-1)?.number;
      const range = first === undefined ? "" : ` (${first}-${last})`;
      return `None of these files has an episode number in this anime${range}. Edit one, then carry the change to the files below it.`;
    }
    return null;
  });

  /** Runs one action at a time, so results can't land on a newer choice of anime or folder. */
  async function run(action: () => Promise<void>) {
    busy = true;
    actionError = null;
    try {
      await action();
    } catch (error) {
      actionError = error instanceof Error ? error.message : String(error);
    } finally {
      busy = false;
    }
  }

  async function planFolder() {
    editedIndex = null;
    if (session.folder !== null && animeStore.anime) {
      await flowResult(session.loadFolder(session.folder, 0));
    }
  }

  async function openFolder(opened: string) {
    const previousFolder = session.folder;
    await flowResult(session.openFolder(opened));
    // Another folder can be another season, whose files would pass for this anime's.
    const isAnotherFolder = previousFolder !== null && previousFolder !== opened;
    if (isAnotherFolder || !animeStore.anime) {
      editedIndex = null;
      await flowResult(animeStore.guess(opened, session.folderFiles));
    } else {
      await planFolder();
    }
  }

  function lookUp(query: string) {
    return run(async () => {
      await flowResult(animeStore.resolve(query));
      await planFolder();
    });
  }

  function pickAnime(aid: number) {
    return run(async () => {
      await flowResult(animeStore.choose(aid));
      await planFolder();
    });
  }

  function chooseAnimeAgain() {
    editedIndex = null;
    actionError = null;
    animeStore.chooseAgain();
  }

  function chooseFolder() {
    return run(async () => {
      const picked = await pickFolder();
      if (picked !== null) {
        await openFolder(picked);
      }
    });
  }

  function dropFolder(dropped: string) {
    return run(() => openFolder(dropped));
  }

  function setEpisode(index: number, episode: number | null) {
    editedIndex = index;
    session.setEpisode(index, episode);
  }

  function apply() {
    return run(async () => {
      try {
        await flowResult(session.apply());
      } catch (error) {
        // Files before the failure have already moved, so the plan's paths are stale.
        await planFolder();
        throw error;
      }
    });
  }
</script>

<FolderDrop {busy} {pathForFile} ondropfolder={dropFolder} onerror={(message) => (actionError = message)} />

<main>
  <header>
    <FolderStep
      folder={folder.current.path}
      fileCount={folder.current.fileNames.length}
      {busy}
      onchoose={chooseFolder}
    />
    <AnimeStep
      {...lookup.current}
      {busy}
      onlookup={lookUp}
      onpick={pickAnime}
      onchooseagain={chooseAnimeAgain}
    />
    {#if actionError}
      <p class="error" role="alert">{actionError}</p>
    {/if}
    {#if hint}
      <p class="hint">{hint}</p>
    {/if}
  </header>

  <div class="files">
    {#if plan.current.isCurrent}
      {#if plan.current.rows.length > 0}
        <FileList
          rows={plan.current.rows}
          {editedIndex}
          {fillDown}
          disabled={isLocked}
          onselect={session.setSelected}
          onepisode={setEpisode}
          onshift={session.shiftFollowing}
          oncount={session.countFollowing}
        />
      {/if}
    {:else}
      <ul>
        {#each folder.current.fileNames as name (name)}<li>{name}</li>{/each}
      </ul>
    {/if}
  </div>

  {#if plan.current.isCurrent}
    <RenameBar
      rows={plan.current.rows}
      {canApply}
      {busy}
      checkingTargets={plan.current.checkingTargets}
      progress={plan.current.progress}
      result={plan.current.result}
      ondeselect={session.deselectUnmatched}
      onapply={apply}
    />
  {/if}
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    height: 100vh;
  }

  header {
    flex: none;
    padding-block: var(--space-s);
    border-bottom: 1px solid var(--border);
  }

  .hint,
  .error {
    margin: 0;
    padding: var(--space-s) var(--space-l);
  }

  .error {
    color: var(--error);
  }

  .files {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    background: var(--surface);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 0.4rem var(--space-l);
    border-bottom: 1px solid var(--border);
    overflow-wrap: anywhere;
  }
</style>
