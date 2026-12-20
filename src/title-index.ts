import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";
import { SaxesParser } from "saxes";
import { inject, singleton } from "tsyringe";
import { Config } from "./config.ts";
import { FETCH, FS, type Fetch, type FileSystem } from "./tokens.ts";

export interface TitleRecord {
  aid: number;
  title: string;
  /** main, official, syn, short */
  type: string;
  lang: string;
}

/** Bytes received so far, and the total if the server told us. */
export type DownloadProgress = (received: number, total: number | null) => void;

/**
 * AniDB's daily title dump (every title of every anime), used for name search.
 * The gzipped dump is kept on disk and only re-downloaded once it's a day old.
 */
@singleton()
export class TitleIndex {
  private records: TitleRecord[] | undefined;

  constructor(
    @inject(Config) private config: Config,
    @inject(FS) private fs: FileSystem,
    @inject(FETCH) private fetch: Fetch,
  ) {}

  async load(onProgress?: DownloadProgress): Promise<TitleRecord[]> {
    if (this.records) {
      return this.records;
    }
    const isFresh = await this.dumpIsFresh();
    if (!isFresh) {
      await this.download(onProgress);
    }
    this.records = await this.parseDump();
    return this.records;
  }

  private async dumpIsFresh(): Promise<boolean> {
    try {
      const stat = await this.fs.stat(this.config.titlesDumpPath);
      const age = Date.now() - stat.mtimeMs;
      return age < this.config.cacheMaxAgeMs;
    } catch {
      return false;
    }
  }

  private async download(onProgress?: DownloadProgress): Promise<void> {
    const response = await this.fetch(this.config.titlesDumpUrl, {
      headers: { "user-agent": this.config.userAgent },
    });
    if (!response.ok || !response.body) {
      throw new Error(`Couldn't download AniDB title dump: HTTP ${response.status}`);
    }
    const lengthHeader = response.headers.get("content-length");
    const total = lengthHeader ? Number(lengthHeader) : null;

    let received = 0;
    const progress = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length;
        onProgress?.(received, total);
        callback(null, chunk);
      },
    });

    // Download to a temp file, then move it into place so a failed download never
    // leaves a truncated dump that looks fresh.
    const dumpPath = this.config.titlesDumpPath;
    const tempPath = `${dumpPath}.part`;
    await this.fs.mkdir(path.dirname(dumpPath), { recursive: true });
    const file = await this.fs.open(tempPath, "w");
    const body = Readable.fromWeb(response.body);
    await pipeline(body, progress, file.createWriteStream());
    await this.fs.rename(tempPath, dumpPath);
  }

  private async parseDump(): Promise<TitleRecord[]> {
    const records: TitleRecord[] = [];
    const parser = new SaxesParser();

    let currentAid = 0;
    let currentTitle: Omit<TitleRecord, "title"> | undefined;
    let titleText = "";

    parser.on("opentag", (node) => {
      if (node.name === "anime") {
        currentAid = Number(node.attributes.aid);
      } else if (node.name === "title") {
        currentTitle = {
          aid: currentAid,
          type: String(node.attributes.type ?? ""),
          lang: String(node.attributes["xml:lang"] ?? ""),
        };
        titleText = "";
      }
    });
    parser.on("text", (text) => {
      if (currentTitle) {
        titleText += text;
      }
    });
    parser.on("closetag", (node) => {
      if (node.name === "title" && currentTitle) {
        records.push({ ...currentTitle, title: titleText });
        currentTitle = undefined;
      }
    });

    const file = await this.fs.open(this.config.titlesDumpPath, "r");
    const gunzip = zlib.createGunzip();
    gunzip.setEncoding("utf8");
    const feedParser = async (chunks: AsyncIterable<string>) => {
      for await (const chunk of chunks) {
        parser.write(chunk);
      }
    };
    await pipeline(file.createReadStream(), gunzip, feedParser);
    parser.close();
    return records;
  }
}
