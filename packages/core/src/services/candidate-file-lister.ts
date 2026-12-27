import path from "node:path";
import { inject, injectable } from "tsyringe";
import { FS, type FileSystem } from "./tokens.ts";

const MEDIA_EXTENSIONS = new Set([
  // video
  ".mkv", ".mp4", ".avi", ".m4v", ".mov", ".wmv", ".webm", ".ogm", ".ts", ".m2ts",
  // subtitles
  ".ass", ".ssa", ".srt", ".sub", ".idx", ".vtt",
]);

export const naturalOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Lists the video and subtitle files directly inside a folder, in natural order. */
@injectable()
export class CandidateFileLister {
  constructor(@inject(FS) private fs: FileSystem) {}

  async list(folder: string): Promise<string[]> {
    const absoluteFolder = path.resolve(folder);
    const entries = await this.fs.readdir(absoluteFolder, { withFileTypes: true });
    const mediaFiles = entries.filter((entry) => {
      const extension = path.extname(entry.name).toLowerCase();
      return entry.isFile() && MEDIA_EXTENSIONS.has(extension);
    });
    const names = mediaFiles.map((entry) => entry.name);
    names.sort(naturalOrder.compare);
    return names.map((name) => path.join(absoluteFolder, name));
  }
}
