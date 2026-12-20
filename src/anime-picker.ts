import ProgressBar from "progress";
import { inject, injectable } from "tsyringe";
import { AniDbClient } from "./anidb-client.ts";
import type { Anime } from "./anime.ts";
import { AnimeRefParser } from "./anime-ref-parser.ts";
import { Prompter } from "./prompter.ts";
import type { DownloadProgress } from "./title-index.ts";
import { TitleSearch } from "./title-search.ts";

/** Resolves the <anime> argument to an Anime, searching by name if needed, and confirms it. */
@injectable()
export class AnimePicker {
  constructor(
    @inject(AnimeRefParser) private refParser: AnimeRefParser,
    @inject(TitleSearch) private titleSearch: TitleSearch,
    @inject(AniDbClient) private client: AniDbClient,
    @inject(Prompter) private prompter: Prompter,
  ) {}

  /** Returns null if the user backs out. */
  async pick(input: string, options: { forceSearch: boolean }): Promise<Anime | null> {
    const ref = this.refParser.parse(input, options);
    const aid = ref.kind === "id" ? ref.aid : await this.searchByName(ref.query);
    if (aid === null) {
      return null;
    }

    const anime = await this.client.getAnime(aid);
    const confirmed = await this.prompter.ask<boolean>({
      type: "confirm",
      message: `Renaming for: ${anime.displayTitle} (aid ${anime.aid}, ${anime.episodes.length} episodes). Continue?`,
      initial: true,
    });
    return confirmed === true ? anime : null;
  }

  private async searchByName(query: string): Promise<number | null> {
    await this.titleSearch.prepare(this.downloadProgressBar());
    const results = this.titleSearch.search(query);
    if (results.length === 0) {
      throw new Error(`No AniDB titles match "${query}"`);
    }

    const choices = results.map((result) => {
      const alsoKnownAs = result.matchedTitle === result.mainTitle ? "" : ` [${result.matchedTitle}]`;
      return {
        title: `${result.mainTitle}${alsoKnownAs} (aid ${result.aid})`,
        value: result.aid,
      };
    });
    // A select rather than autocomplete: prompts' autocomplete treats Escape as
    // "submit the highlighted item", which would make backing out impossible.
    const terminalRows = process.stdout.rows ?? 24;
    return this.prompter.ask<number>({
      type: "select",
      message: `Which anime matches "${query}"?`,
      choices,
      optionsPerPage: Math.max(5, terminalRows - 4),
    });
  }

  private downloadProgressBar(): DownloadProgress {
    let bar: ProgressBar | undefined;
    let lastReceived = 0;
    return (received, total) => {
      if (total === null) {
        return;
      }
      bar ??= new ProgressBar("Downloading AniDB titles [:bar] :percent :etas", { total, width: 30 });
      bar.tick(received - lastReceived);
      lastReceived = received;
    };
  }
}
