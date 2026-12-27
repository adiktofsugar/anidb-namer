import { type Anime, AnimeStore } from "@anidb-namer/core";
import { flowResult, reaction } from "mobx";
import ProgressBar from "progress";
import { inject, injectable } from "tsyringe";
import { Prompter } from "./prompter.ts";

/** Terminal UI over `AnimeStore`: resolves <anime>, lets you pick a search result, confirms. */
@injectable()
export class AnimePicker {
  constructor(
    @inject(AnimeStore) private store: AnimeStore,
    @inject(Prompter) private prompter: Prompter,
  ) {}

  /** Returns null if the user backs out. Throws if the anime can't be found. */
  async pick(input: string, options: { forceSearch: boolean }): Promise<Anime | null> {
    const stopProgress = this.showDownloadProgress();
    try {
      await flowResult(this.store.resolve(input, options));
    } finally {
      stopProgress();
    }

    if (this.store.status === "choosing") {
      const aid = await this.chooseSearchResult(input);
      if (aid === null) {
        return null;
      }
      await flowResult(this.store.choose(aid));
    }

    const anime = this.store.anime;
    if (this.store.status === "error" || !anime) {
      throw new Error(this.store.error ?? "Couldn't load the anime");
    }

    const confirmed = await this.prompter.ask<boolean>({
      type: "confirm",
      message: `Renaming for: ${anime.displayTitle} (aid ${anime.aid}, ${anime.episodes.length} episodes). Continue?`,
      initial: true,
    });
    return confirmed === true ? anime : null;
  }

  private async chooseSearchResult(query: string): Promise<number | null> {
    const choices = this.store.searchResults.map((result) => {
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

  /** Draws a progress bar while the store reports a title-dump download. Returns a stop function. */
  private showDownloadProgress(): () => void {
    let bar: ProgressBar | undefined;
    let lastReceived = 0;
    return reaction(
      () => this.store.download,
      (download) => {
        if (!download || download.total === null) {
          return;
        }
        bar ??= new ProgressBar("Downloading AniDB titles [:bar] :percent :etas", {
          total: download.total,
          width: 30,
        });
        bar.tick(download.received - lastReceived);
        lastReceived = download.received;
      },
    );
  }
}
