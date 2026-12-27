import path from "node:path";
import { inject, injectable } from "tsyringe";
import type { Anime, PlanEntry, RenameProgress, RenameResult } from "../shared/anime.ts";
import { TargetNamer } from "../shared/target-namer.ts";
import { FileExistence } from "./file-existence.ts";
import { FS, type FileSystem } from "./tokens.ts";

/** Carries out a plan. Never overwrites an existing file. */
@injectable()
export class RenameExecutor {
  constructor(
    @inject(TargetNamer) private targetNamer: TargetNamer,
    @inject(FileExistence) private fileExistence: FileExistence,
    @inject(FS) private fs: FileSystem,
  ) {}

  async apply(entries: PlanEntry[], anime: Anime, onProgress?: RenameProgress): Promise<RenameResult> {
    const result: RenameResult = { renamed: [], skipped: [] };
    let done = 0;
    for (const entry of entries) {
      await this.applyOne(entry, anime, result);
      done += 1;
      onProgress?.(done, entries.length);
    }
    return result;
  }

  private async applyOne(entry: PlanEntry, anime: Anime, result: RenameResult): Promise<void> {
    const targetPath = this.targetNamer.targetPath(entry, anime);
    if (targetPath === null) {
      result.skipped.push({ file: entry.source, reason: "no episode" });
      return;
    }
    if (this.targetNamer.samePath(targetPath, entry.source)) {
      return;
    }
    const targetExists = await this.fileExistence.exists(targetPath);
    if (targetExists) {
      result.skipped.push({ file: entry.source, reason: `${path.basename(targetPath)} already exists` });
      return;
    }
    await this.fs.rename(entry.source, targetPath);
    result.renamed.push({ from: entry.source, to: targetPath });
  }
}
