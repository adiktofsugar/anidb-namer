import type {
  Anime,
  AnimeGuess,
  DownloadProgress,
  FolderPlan,
  NamerApi,
  PlanEntry,
  RenameProgress,
  RenameResult,
  SearchResult,
} from "@anidb-namer/core/shared";
import type { DesktopBridge, NamerArgs, NamerMethod, NamerValue } from "../../ipc/namer-ipc.ts";

type ProgressListener = (current: number, total: number | null) => void;

/** `NamerApi` for the renderer: every call runs in the main process. */
export class IpcNamerApi implements NamerApi {
  private lastRequestId = 0;
  private progressListeners = new Map<number, ProgressListener>();

  constructor(private bridge: Pick<DesktopBridge, "invoke" | "onProgress">) {
    bridge.onProgress(({ requestId, current, total }) => {
      this.progressListeners.get(requestId)?.(current, total);
    });
  }

  getAnime(aid: number): Promise<Anime> {
    return this.call("getAnime", [aid]);
  }

  searchTitles(query: string, onProgress?: DownloadProgress): Promise<SearchResult[]> {
    return this.call("searchTitles", [query], onProgress);
  }

  guessAnime(folder: string, files: string[], onProgress?: DownloadProgress): Promise<AnimeGuess> {
    return this.call("guessAnime", [folder, files], onProgress);
  }

  listFolder(folder: string): Promise<string[]> {
    return this.call("listFolder", [folder]);
  }

  planFolder(files: string[], anime: Anime, offset: number): Promise<FolderPlan> {
    return this.call("planFolder", [files, anime, offset]);
  }

  existingPaths(paths: string[]): Promise<string[]> {
    return this.call("existingPaths", [paths]);
  }

  applyRenames(entries: PlanEntry[], anime: Anime, onProgress?: RenameProgress): Promise<RenameResult> {
    return this.call("applyRenames", [entries, anime], (done, total) => {
      onProgress?.(done, total ?? entries.length);
    });
  }

  private async call<M extends NamerMethod>(
    method: M,
    args: NamerArgs[M],
    onProgress?: ProgressListener,
  ): Promise<NamerValue<M>> {
    this.lastRequestId += 1;
    const requestId = this.lastRequestId;
    if (onProgress) {
      this.progressListeners.set(requestId, onProgress);
    }
    try {
      const reply = await this.bridge.invoke(method, requestId, args);
      if (!reply.ok) {
        throw new Error(reply.message);
      }
      return reply.value;
    } finally {
      this.progressListeners.delete(requestId);
    }
  }
}
