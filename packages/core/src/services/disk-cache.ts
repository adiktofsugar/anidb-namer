import path from "node:path";
import { inject, singleton } from "tsyringe";
import { Config } from "./config.ts";
import { FS, type FileSystem } from "./tokens.ts";

interface CacheRecord<T> {
  savedAt: number;
  value: T;
}

/** Small JSON-file cache with a max age, keyed by a relative path like "anime/18104". */
@singleton()
export class DiskCache {
  constructor(
    @inject(Config) private config: Config,
    @inject(FS) private fs: FileSystem,
  ) {}

  async get<T>(key: string, maxAgeMs: number): Promise<T | undefined> {
    const file = this.fileFor(key);
    let text: string;
    try {
      text = await this.fs.readFile(file, "utf8");
    } catch {
      return undefined;
    }
    const record = JSON.parse(text) as CacheRecord<T>;
    const age = Date.now() - record.savedAt;
    if (age > maxAgeMs) {
      return undefined;
    }
    return record.value;
  }

  async set<T>(key: string, value: T): Promise<void> {
    const file = this.fileFor(key);
    const record: CacheRecord<T> = { savedAt: Date.now(), value };
    await this.fs.mkdir(path.dirname(file), { recursive: true });
    await this.fs.writeFile(file, JSON.stringify(record));
  }

  private fileFor(key: string): string {
    return path.join(this.config.cacheDir, `${key}.json`);
  }
}
