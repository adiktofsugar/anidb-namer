import { inject, injectable } from "tsyringe";
import { FS, type FileSystem } from "./tokens.ts";

@injectable()
export class FileExistence {
  constructor(@inject(FS) private fs: FileSystem) {}

  async exists(file: string): Promise<boolean> {
    try {
      await this.fs.access(file);
      return true;
    } catch {
      return false;
    }
  }
}
