<script lang="ts">
  import type { Anime, SearchResult } from "@anidb-namer/core/shared";
  import type { AnimeStatus, DownloadState } from "@anidb-namer/core/stores";
  import Step from "./Step.svelte";

  interface Props {
    status: AnimeStatus;
    error: string | null;
    anime: Anime | null;
    results: SearchResult[];
    guessedFrom: string | null;
    download: DownloadState | null;
    canChooseAgain: boolean;
    busy: boolean;
    onlookup: (query: string) => void;
    onpick: (aid: number) => void;
    onchooseagain: () => void;
  }
  const {
    status,
    error,
    anime,
    results,
    guessedFrom,
    download,
    canChooseAgain,
    busy,
    onlookup,
    onpick,
    onchooseagain,
  }: Props = $props();

  let query = $state("");
  /** undefined (an indeterminate bar) when the server didn't say how big the download is. */
  const downloadFraction = $derived(download?.total ? download.received / download.total : undefined);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onlookup(query);
  }
</script>

<Step number={2}>
  <form onsubmit={submit}>
    <input aria-label="Anime" bind:value={query} placeholder="AniDB URL, ID, or name" disabled={busy} />
    <button class={{ primary: anime === null }} disabled={busy || query.trim() === ""}>Look up</button>
  </form>
  {#if canChooseAgain}
    <button class="link" disabled={busy} onclick={onchooseagain}>Back to the list of matches</button>
  {/if}

  {#if status === "loading"}
    <p role="status">
      Loading...
      {#if download}
        <progress aria-label="Downloading AniDB's title list" value={downloadFraction}></progress>
      {/if}
    </p>
  {:else if status === "choosing"}
    {#if guessedFrom !== null}
      <p>Possible matches for "{guessedFrom}"</p>
    {/if}
    <ul>
      {#each results as result (result.aid)}
        <li>
          <button disabled={busy} onclick={() => onpick(result.aid)}>
            {result.mainTitle}
            {#if result.matchedTitle !== result.mainTitle}
              <span class="muted">{result.matchedTitle}</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {:else if anime}
    <div class="anime">
      <h1>{anime.displayTitle}</h1>
      <span class="muted">{anime.episodes.length === 1 ? "1 episode" : `${anime.episodes.length} episodes`}</span>
    </div>
  {/if}
  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
</Step>

<style>
  form {
    display: flex;
    gap: var(--space-s);
  }

  input {
    flex: 1;
    min-width: 0;
    max-width: 32rem;
  }

  .link {
    margin-top: var(--space-s);
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    text-decoration: underline;
  }

  .link:hover:enabled {
    background: none;
    text-decoration-thickness: 2px;
  }

  p {
    margin: var(--space-s) 0 0;
  }

  ul {
    max-height: 14rem;
    margin: var(--space-s) 0 0;
    padding: 0;
    overflow-y: auto;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    list-style: none;
  }

  li button {
    display: block;
    width: 100%;
    border: 0;
    border-radius: 0;
    text-align: left;
  }

  li button:focus-visible {
    outline-offset: -2px;
  }

  li .muted {
    display: block;
    font-size: 0.9em;
  }

  .anime {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--space-m);
    margin-top: var(--space-s);
  }

  h1 {
    margin: 0;
    font-size: 1.25rem;
  }

  .muted {
    color: var(--muted);
  }

  .error {
    color: var(--error);
  }
</style>
