import type { NamerApi } from "@anidb-namer/core/shared";

/** The contract between the main process, the preload script, and the renderer. */

export const NAMER_METHODS = [
  "getAnime",
  "searchTitles",
  "guessAnime",
  "listFolder",
  "planFolder",
  "existingPaths",
  "applyRenames",
] as const satisfies readonly (keyof NamerApi)[];
export type NamerMethod = (typeof NAMER_METHODS)[number];

type WithoutCallback<Args extends unknown[]> = Args extends [...infer Data, (...args: never[]) => void] ? Data : Args;

/** Each method's arguments minus the progress callback, which can't cross IPC. */
export type NamerArgs = {
  [M in keyof NamerApi]: WithoutCallback<Required<Parameters<NamerApi[M]>>>;
};
export type NamerValue<M extends NamerMethod> = Awaited<ReturnType<NamerApi[M]>>;

/**
 * Failures are returned, not thrown: Electron rewrites errors thrown by a handler to
 * "Error invoking remote method ...", and that text would reach the user.
 */
export type NamerReply<T> = { ok: true; value: T } | { ok: false; message: string };

export interface ProgressEvent {
  requestId: number;
  current: number;
  total: number | null;
}

export const PROGRESS_CHANNEL = "namer:progress";
export const PICK_FOLDER_CHANNEL = "dialog:pick-folder";

export function namerChannel(method: NamerMethod): `namer:${NamerMethod}` {
  return `namer:${method}`;
}

/** What the preload script exposes to the page as `window.desktop`. */
export interface DesktopBridge {
  invoke<M extends NamerMethod>(method: M, requestId: number, args: NamerArgs[M]): Promise<NamerReply<NamerValue<M>>>;
  onProgress(listener: (event: ProgressEvent) => void): void;
  /** null when the user cancels. */
  pickFolder(): Promise<string | null>;
  /** Full path of a dropped file or folder, which the page can't see for itself. */
  pathForFile(file: File): string;
}
