<script lang="ts">
  import type { AnimeStore, RenameSessionStore } from "@anidb-namer/core/stores";
  import { flowResult } from "mobx";
  import path from "pathe";
  import { fromMobx } from "./from-mobx.ts";

  interface Props {
    animeStore: AnimeStore;
    session: RenameSessionStore;
    pickFolder: () => Promise<string | null>;
  }
  const { animeStore, session, pickFolder }: Props = $props();

  let query = $state("");
  let folder = $state<string | null>(null);
  /** The anime the current plan was matched against. */
  let plannedAid = $state<number | null>(null);
  let busy = $state(false);
  let actionError = $state<string | null>(null);

  const lookup = fromMobx(() => ({
    status: animeStore.status,
    error: animeStore.error,
    anime: animeStore.anime,
    results: animeStore.searchResults.map((result) => ({ ...result })),
    download: animeStore.download,
  }));

  const plan = fromMobx(() => ({
    rows: session.entries.map((entry, index) => ({
      source: entry.source,
      newName: session.targetFor(index)?.name ?? null,
      problems: (session.problems.get(entry.source) ?? []).map((problem) => problem.message),
    })),
    skipped: session.skipped.map((file) => path.basename(file)),
    isExactMatch: session.isExactMatch,
    checkingTargets: session.checkingTargets,
    progress: session.applyProgress,
    result: session.result,
  }));

  const anime = $derived(lookup.current.anime);
  /** undefined (an indeterminate bar) when the server didn't say how big the download is. */
  const downloadFraction = $derived.by(() => {
    const download = lookup.current.download;
    return download?.total ? download.received / download.total : undefined;
  });
  const planIsCurrent = $derived(anime !== null && plannedAid === anime.aid);
  const canApply = $derived(planIsCurrent && plan.current.isExactMatch && plan.current.result === null && !busy);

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

  /**
   * Episode numbers are only right for the anime they were matched against, so a new anime
   * needs a new plan before anything can be renamed.
   */
  async function planFolder() {
    plannedAid = null;
    const aid = animeStore.anime?.aid;
    if (folder === null || aid === undefined) {
      return;
    }
    await flowResult(session.loadFolder(folder, 0));
    plannedAid = aid;
  }

  function lookUp(event: SubmitEvent) {
    event.preventDefault();
    return run(async () => {
      await flowResult(animeStore.resolve(query));
      await planFolder();
    });
  }

  function choose(aid: number) {
    return run(async () => {
      await flowResult(animeStore.choose(aid));
      await planFolder();
    });
  }

  function chooseFolder() {
    return run(async () => {
      const picked = await pickFolder();
      if (picked !== null) {
        folder = picked;
        await planFolder();
      }
    });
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

<main>
  <form onsubmit={lookUp}>
    <label>
      Anime
      <input bind:value={query} placeholder="AniDB URL, ID, or name" disabled={busy} />
    </label>
    <button disabled={busy || query.trim() === ""}>Look up</button>
  </form>

  {#if lookup.current.status === "loading"}
    <p role="status">
      Loading...
      {#if lookup.current.download}
        <progress value={downloadFraction}></progress>
      {/if}
    </p>
  {:else if lookup.current.status === "choosing"}
    <ul>
      {#each lookup.current.results as result (result.aid)}
        <li>
          <button disabled={busy} onclick={() => choose(result.aid)}>{result.mainTitle}</button>
          {#if result.matchedTitle !== result.mainTitle}({result.matchedTitle}){/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if lookup.current.error}
    <p role="alert">{lookup.current.error}</p>
  {/if}
  {#if actionError}
    <p role="alert">{actionError}</p>
  {/if}

  {#if anime}
    <h1>{anime.displayTitle}</h1>
    <p>{anime.episodes.length} episodes</p>
    <button disabled={busy} onclick={chooseFolder}>Choose folder</button>
    {#if folder}<code>{folder}</code>{/if}
  {/if}

  {#if planIsCurrent}
    <table>
      <thead>
        <tr><th>Original</th><th>New</th><th>Problems</th></tr>
      </thead>
      <tbody>
        {#each plan.current.rows as row (row.source)}
          <tr>
            <td>{path.basename(row.source)}</td>
            <td>{row.newName ?? "no episode"}</td>
            <td>{row.problems.join("; ")}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    {#if plan.current.skipped.length > 0}
      <h2>Skipped (doesn't look like this series)</h2>
      <ul>
        {#each plan.current.skipped as name (name)}<li>{name}</li>{/each}
      </ul>
    {/if}

    {#if plan.current.result}
      <p role="status">Renamed {plan.current.result.renamed.length} files</p>
      <ul>
        {#each plan.current.result.skipped as { file, reason } (file)}
          <li>Not renamed: {path.basename(file)} ({reason})</li>
        {/each}
      </ul>
    {:else}
      <button disabled={!canApply} onclick={apply}>Rename {plan.current.rows.length} files</button>
      {#if busy && plan.current.progress}
        <progress value={plan.current.progress.done} max={plan.current.progress.total}></progress>
      {:else if plan.current.rows.length === 0}
        <p>No files here match this anime.</p>
      {:else if plan.current.checkingTargets}
        <p>Checking for existing files...</p>
      {:else if !plan.current.isExactMatch}
        <p>Every file needs a matching episode and no problems before renaming.</p>
      {/if}
    {/if}
  {/if}
</main>
