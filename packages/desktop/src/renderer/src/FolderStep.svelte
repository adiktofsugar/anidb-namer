<script lang="ts">
  import { countFiles } from "./file-row.ts";
  import Step from "./Step.svelte";

  interface Props {
    folder: string | null;
    fileCount: number;
    busy: boolean;
    onchoose: () => void;
  }
  const { folder, fileCount, busy, onchoose }: Props = $props();
</script>

<Step number={1}>
  <div class="row">
    <button class={{ primary: folder === null }} disabled={busy} onclick={onchoose}>
      {folder === null ? "Choose folder" : "Change folder"}
    </button>
    {#if folder === null}
      <span class="muted">Pick the folder with the files you want to rename, or drop it here.</span>
    {:else}
      <span class="folder">{folder}</span>
      <span class="muted">{countFiles(fileCount)}</span>
    {/if}
  </div>
</Step>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-s) var(--space-m);
  }

  .folder {
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 600;
  }

  .muted {
    color: var(--muted);
  }
</style>
