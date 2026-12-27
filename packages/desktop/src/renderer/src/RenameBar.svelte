<script lang="ts">
  import type { RenameResult } from "@anidb-namer/core/shared";
  import type { ApplyProgress } from "@anidb-namer/core/stores";
  import path from "pathe";
  import { countFiles, type FileRow } from "./file-row.ts";

  interface Props {
    rows: FileRow[];
    canApply: boolean;
    busy: boolean;
    checkingTargets: boolean;
    progress: ApplyProgress | null;
    result: RenameResult | null;
    ondeselect: () => void;
    onapply: () => void;
  }
  const { rows, canApply, busy, checkingTargets, progress, result, ondeselect, onapply }: Props = $props();

  const selectedRows = $derived(rows.filter((row) => row.isSelected));
  const errorCount = $derived(selectedRows.filter((row) => row.errors.length > 0).length);
  const hasUnmatched = $derived(selectedRows.some((row) => row.newName === null));
</script>

<footer>
  {#if result}
    <div>
      <p class="success" role="status">Renamed {countFiles(result.renamed.length)}</p>
      {#if result.skipped.length > 0}
        <ul>
          {#each result.skipped as { file, reason } (file)}
            <li>Not renamed: {path.basename(file)} ({reason})</li>
          {/each}
        </ul>
      {/if}
    </div>
  {:else}
    <div class="status">
      {#if busy && progress}
        <progress aria-label="Renaming files" value={progress.done} max={progress.total}></progress>
      {:else if errorCount > 0}
        <span class="error">{countFiles(errorCount)} {errorCount === 1 ? "needs" : "need"} attention</span>
        {#if hasUnmatched}
          <button disabled={busy} onclick={ondeselect}>Deselect files without a match</button>
        {/if}
      {:else if checkingTargets}
        <span class="muted">Checking for existing files...</span>
      {:else if selectedRows.length === 0}
        <span class="muted">No files selected</span>
      {/if}
    </div>
    <button class="primary" disabled={!canApply} onclick={onapply}>Rename {countFiles(selectedRows.length)}</button>
  {/if}
</footer>

<style>
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-m);
    min-height: 3.75rem;
    padding: var(--space-m) var(--space-l);
    border-top: 1px solid var(--border);
    background: var(--surface);
  }

  footer > .primary {
    flex: none;
  }

  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-s) var(--space-m);
  }

  p {
    margin: 0;
  }

  ul {
    max-height: 8rem;
    margin: var(--space-s) 0 0;
    padding-left: 1.2rem;
    overflow-y: auto;
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--muted);
  }

  .error {
    color: var(--error);
    font-weight: 600;
  }

  .success {
    color: var(--success);
    font-weight: 600;
  }
</style>
