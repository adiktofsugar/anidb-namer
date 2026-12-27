import { makeAutoObservable, toJS } from "mobx";
import { inject, singleton } from "tsyringe";
import { NAMER_API, type NamerApi } from "../api/namer-api.ts";
import type { Anime, SearchResult } from "../shared/anime.ts";
import { type AnimeRef, AnimeRefParser } from "../shared/anime-ref-parser.ts";
import { flowAwait } from "./flow-await.ts";

/**
 * - idle: nothing requested yet
 * - loading: fetching an anime or searching titles
 * - choosing: a name search or a guess found results; waiting for `choose(aid)`
 * - ready: `anime` is set
 * - error: `error` says why
 */
export type AnimeStatus = "idle" | "loading" | "choosing" | "ready" | "error";

export interface DownloadState {
  received: number;
  total: number | null;
}

/** Which anime we're renaming for: resolving a URL / ID / name, and searching by name. */
@singleton()
export class AnimeStore {
  status: AnimeStatus = "idle";
  error: string | null = null;
  anime: Anime | null = null;
  searchResults: SearchResult[] = [];
  /** The title `searchResults` were guessed from, or null if they're from a search. */
  guessedFrom: string | null = null;
  /** Progress of the title-dump download a name search or guess may trigger. */
  download: DownloadState | null = null;

  constructor(
    @inject(NAMER_API) private api: NamerApi,
    @inject(AnimeRefParser) private refParser: AnimeRefParser,
  ) {
    makeAutoObservable<this, "api" | "refParser" | "fetchAnime">(
      this,
      { api: false, refParser: false, fetchAnime: false },
      { autoBind: true },
    );
  }

  /** True once one of `searchResults` was picked, even if it then failed to load. */
  get canChooseAgain(): boolean {
    const hasPicked = this.status === "ready" || this.status === "error";
    return hasPicked && this.searchResults.length > 0;
  }

  /** Accepts an AniDB URL, an ID, or a name (searched; then call `choose`). */
  *resolve(input: string, options: { forceSearch?: boolean } = {}) {
    this.reset();
    let ref: AnimeRef;
    try {
      ref = this.refParser.parse(input, options);
    } catch (error) {
      this.fail(error);
      return;
    }

    if (ref.kind === "id") {
      yield* this.fetchAnime(ref.aid);
      return;
    }

    this.status = "loading";
    try {
      const results = yield* flowAwait(this.api.searchTitles(ref.query, this.setDownload));
      this.searchResults = results;
      if (results.length === 0) {
        this.status = "error";
        this.error = `No AniDB titles match "${ref.query}"`;
        return;
      }
      this.status = "choosing";
    } catch (error) {
      this.fail(error);
    }
  }

  /** Finds anime a folder might be for. Never picks one: even an exact title can be a remake's. */
  *guess(folder: string, files: string[]) {
    this.reset();
    this.status = "loading";
    const plainFiles = toJS(files);
    try {
      const guess = yield* flowAwait(this.api.guessAnime(folder, plainFiles, this.setDownload));
      if (guess.results.length === 0) {
        this.status = "idle";
        return;
      }
      this.searchResults = guess.results;
      this.guessedFrom = guess.query;
      this.status = "choosing";
    } catch (error) {
      this.fail(error);
    }
  }

  /** Picks one of `searchResults`. */
  *choose(aid: number) {
    yield* this.fetchAnime(aid);
  }

  /** Goes back to `searchResults`, in case the wrong one was picked. */
  chooseAgain(): void {
    if (this.canChooseAgain) {
      this.anime = null;
      this.error = null;
      this.status = "choosing";
    }
  }

  reset(): void {
    this.status = "idle";
    this.error = null;
    this.anime = null;
    this.searchResults = [];
    this.guessedFrom = null;
    this.download = null;
  }

  setDownload(received: number, total: number | null): void {
    this.download = { received, total };
  }

  /** Plain generator (not its own flow), so `resolve` and `choose` can delegate with `yield*`. */
  private *fetchAnime(aid: number) {
    this.status = "loading";
    this.error = null;
    try {
      const anime = yield* flowAwait(this.api.getAnime(aid));
      this.anime = anime;
      this.status = "ready";
    } catch (error) {
      this.fail(error);
    }
  }

  private fail(error: unknown): void {
    this.status = "error";
    this.error = error instanceof Error ? error.message : String(error);
  }
}
