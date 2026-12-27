<script lang="ts">
  import type { FillDownOptions } from "@anidb-namer/core/stores";
  import type { FileRow } from "./file-row.ts";

  interface Props {
    rows: FileRow[];
    editedIndex: number | null;
    fillDown: FillDownOptions | null;
    disabled: boolean;
    onselect: (index: number, isSelected: boolean) => void;
    onepisode: (index: number, episode: number | null) => void;
    onshift: (index: number) => void;
    oncount: (index: number) => void;
  }
  const { rows, editedIndex, fillDown, disabled, onselect, onepisode, onshift, oncount }: Props = $props();

  function changeEpisode(index: number, input: HTMLInputElement) {
    const episode = input.value === "" ? null : input.valueAsNumber;
    onepisode(index, episode);
  }

  function shiftLabel(shift: number): string {
    if (shift === 0) {
      return "Reset the files below to their original numbers";
    }
    const signedShift = shift > 0 ? `+${shift}` : String(shift);
    return `Shift the files below by ${signedShift}`;
  }
</script>

<table>
  <thead>
    <tr>
      <th class="check"><span class="visually-hidden">Rename</span></th>
      <th>Original</th>
      <th class="episode">Episode</th>
      <th>New name</th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row, index (row.source)}
      <tr class={{ deselected: !row.isSelected, "has-error": row.errors.length > 0 }}>
        <td class="check">
          <input
            type="checkbox"
            aria-label="Rename {row.name}"
            checked={row.isSelected}
            {disabled}
            onchange={(event) => onselect(index, event.currentTarget.checked)}
          />
        </td>
        <td class="name">{row.name}</td>
        <td class="episode">
          <input
            type="number"
            min="1"
            aria-label="Episode for {row.name}"
            value={row.episode ?? ""}
            {disabled}
            oninput={(event) => changeEpisode(index, event.currentTarget)}
          />
        </td>
        <td class="name">
          {#if row.newName}
            <div>{row.newName}</div>
          {:else if !row.isSelected}
            <div>{row.note}</div>
          {/if}
          {#each row.errors as error (error)}
            <div class="error"><span aria-hidden="true">⚠</span> {error}</div>
          {/each}
        </td>
      </tr>
      {#if index === editedIndex && !disabled && fillDown && (fillDown.shift !== null || fillDown.countFrom !== null)}
        <tr class="fill-down">
          <td></td>
          <td colspan="3">
            <div class="fill-down-buttons">
              {#if fillDown.shift !== null}
                <button onclick={() => onshift(index)}>
                  <span aria-hidden="true">↓</span>
                  {shiftLabel(fillDown.shift)}
                </button>
              {/if}
              {#if fillDown.countFrom !== null}
                <button onclick={() => oncount(index)}>
                  <span aria-hidden="true">↓</span>
                  Number the files below {fillDown.countFrom}, {fillDown.countFrom + 1}, {fillDown.countFrom + 2}...
                </button>
              {/if}
            </div>
          </td>
        </tr>
      {/if}
    {/each}
  </tbody>
</table>

<style>
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: var(--space-s);
    background: var(--surface);
    box-shadow: inset 0 -1px var(--border);
    color: var(--muted);
    font-size: 0.9em;
    font-weight: 600;
    text-align: left;
  }

  td {
    padding: 0.35rem var(--space-s);
    border-bottom: 1px solid var(--border);
  }

  .check {
    width: 3rem;
    padding-left: var(--space-l);
  }

  .check input {
    display: block;
    margin: 0;
  }

  .episode {
    width: 6rem;
  }

  .episode input {
    width: 100%;
    padding-block: 0.2rem;
    font-variant-numeric: tabular-nums;
  }

  .name {
    overflow-wrap: anywhere;
  }

  .deselected .name {
    color: var(--muted);
  }

  .has-error {
    background: var(--error-surface);
  }

  .error {
    color: var(--error);
  }

  .fill-down td {
    padding-top: var(--space-s);
    padding-bottom: var(--space-s);
    background: var(--surface-hover);
  }

  .fill-down-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-s);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
