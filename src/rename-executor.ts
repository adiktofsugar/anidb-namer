import path from "node:path";
import { inject, injectable } from "tsyringe";
import type { Anime, PlanEntry } from "./anime.ts";
import { FileExistence } from "./file-existence.ts";
import { RenamePlanner } from "./rename-planner.ts";
import { FS, type FileSystem } from "./tokens.ts";

export interface RenameResult {
  renamed: { from: string; to: string }[];
  skipped: { file: string; reason: string }[];
}

/** Carries out a plan. Never overwrites an existing file. */
@injectable()
export class RenameExecutor {
  constructor(
    @inject(RenamePlanner) private planner: RenamePlanner,
    @inject(FileExistence) private fileExistence: FileExistence,
    @inject(FS) private fs: FileSystem,
  ) {}

  async apply(entries: PlanEntry[], anime: Anime, onProgress?: () => void): Promise<RenameResult> {
    const result: RenameResult = { renamed: [], skipped: [] };
    for (const entry of entries) {
      await this.applyOne(entry, anime, result);
      onProgress?.();
    }
    return result;
  }

  private async applyOne(entry: PlanEntry, anime: Anime, result: RenameResult): Promise<void> {
    const target = this.planner.targetName(entry, anime);
    if (target === null) {
      result.skipped.push({ file: entry.source, reason: "no episode" });
      return;
    }
    const targetPath = path.join(path.dirname(entry.source), target);
    if (targetPath === entry.source) {
      return;
    }
    const targetExists = await this.fileExistence.exists(targetPath);
    if (targetExists) {
      result.skipped.push({ file: entry.source, reason: `${target} already exists` });
      return;
    }
    await this.fs.rename(entry.source, targetPath);
    result.renamed.push({ from: entry.source, to: targetPath });
  }

}
