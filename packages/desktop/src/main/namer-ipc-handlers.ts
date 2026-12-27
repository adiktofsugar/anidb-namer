import type { NamerApi } from "@anidb-namer/core/shared";
import type { IpcMain } from "electron";
import {
  NAMER_METHODS,
  type NamerArgs,
  type NamerReply,
  namerChannel,
  PROGRESS_CHANNEL,
  type ProgressEvent,
} from "../ipc/namer-ipc.ts";

type ReportProgress = (current: number, total: number | null) => void;

type NamerHandlers = {
  [M in keyof NamerApi]: (args: NamerArgs[M], reportProgress: ReportProgress) => ReturnType<NamerApi[M]>;
};

/** Answers the renderer's `IpcNamerApi` calls with a real `NamerApi`. */
export function registerNamerIpc(ipcMain: Pick<IpcMain, "handle">, api: NamerApi): void {
  const handlers: NamerHandlers = {
    getAnime: ([aid]) => api.getAnime(aid),
    searchTitles: ([query], reportProgress) => api.searchTitles(query, reportProgress),
    guessAnime: ([folder, files], reportProgress) => api.guessAnime(folder, files, reportProgress),
    listFolder: ([folder]) => api.listFolder(folder),
    planFolder: ([files, anime, offset]) => api.planFolder(files, anime, offset),
    existingPaths: ([paths]) => api.existingPaths(paths),
    applyRenames: ([entries, anime], reportProgress) => api.applyRenames(entries, anime, reportProgress),
  };

  for (const method of NAMER_METHODS) {
    ipcMain.handle(namerChannel(method), async (event, requestId, args): Promise<NamerReply<unknown>> => {
      const reportProgress: ReportProgress = (current, total) => {
        // The window can close while a download or rename is still running.
        if (!event.sender.isDestroyed()) {
          const progress: ProgressEvent = { requestId, current, total };
          event.sender.send(PROGRESS_CHANNEL, progress);
        }
      };
      try {
        const value = await handlers[method](args, reportProgress);
        return { ok: true, value };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { ok: false, message };
      }
    });
  }
}
