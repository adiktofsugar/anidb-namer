<script lang="ts">
  interface Props {
    busy: boolean;
    pathForFile: (file: File) => string;
    ondropfolder: (folder: string) => void;
    onerror: (message: string) => void;
  }
  const { busy, pathForFile, ondropfolder, onerror }: Props = $props();

  let isDragging = $state(false);

  /** False for dragged text, which should still drop into the inputs. */
  function hasFiles(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes("Files") ?? false;
  }

  function dragOver(event: DragEvent) {
    if (!event.dataTransfer || !hasFiles(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? "none" : "link";
    isDragging = !busy;
  }

  function dragLeave(event: DragEvent) {
    // Also fires when moving between elements; only leaving the window has no related target.
    if (event.relatedTarget === null) {
      isDragging = false;
    }
  }

  /** The pointer is silent during a drag, so moving means it ended, even without a dragleave. */
  function pointerMove() {
    isDragging = false;
  }

  function drop(event: DragEvent) {
    isDragging = false;
    if (!event.dataTransfer || !hasFiles(event)) {
      return;
    }
    event.preventDefault();
    if (busy) {
      return;
    }
    const { items, files } = event.dataTransfer;
    const [file] = files;
    const isFolder = items[0]?.webkitGetAsEntry()?.isDirectory ?? false;
    if (!file || files.length !== 1 || !isFolder) {
      onerror("Drop a single folder.");
      return;
    }
    ondropfolder(pathForFile(file));
  }
</script>

<svelte:window ondragover={dragOver} ondragleave={dragLeave} ondrop={drop} onpointermove={pointerMove} />

{#if isDragging}
  <div class="overlay">Drop a folder to open it</div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 2;
    display: grid;
    place-items: center;
    border: 3px dashed var(--accent);
    background: color-mix(in srgb, var(--page) 88%, transparent);
    font-size: 1.25rem;
    font-weight: 600;
    /* Otherwise the overlay appearing under the pointer counts as leaving the page. */
    pointer-events: none;
  }
</style>
