import path from "node:path";
import { inject, injectable } from "tsyringe";
import type { AnimeGuess, DownloadProgress, SearchResult } from "../shared/anime.ts";
import { FilenameParser, type ParsedFilename } from "./filename-parser.ts";
import { MAX_RESULTS, TitleSearch } from "./title-search.ts";

/** What a file or folder name says about which anime it's for. */
interface SeriesName {
  title: string;
  season: number | null;
  year: number | null;
}

const TRAILING_SEASON = /\s+S(\d{1,2})$/i;
const BRACKETED_TAG = /\[[^\]]*\]/g;
const ANY_LETTER = /\p{L}/u;

/** Suggests which anime a folder is for, from the names of its files and of the folder itself. */
@injectable()
export class AnimeGuesser {
  constructor(
    @inject(FilenameParser) private filenameParser: FilenameParser,
    @inject(TitleSearch) private titleSearch: TitleSearch,
  ) {}

  async guess(folder: string, files: string[], onProgress?: DownloadProgress): Promise<AnimeGuess> {
    const names = files.length > 0 ? this.seriesNames(folder, files) : [];
    const [bestName] = names;
    if (!bestName) {
      return { query: null, results: [] };
    }
    await this.titleSearch.prepare(onProgress);

    // Fuzzy ranking confuses seasons, so exact titles go first.
    const exactTitles = names.flatMap(titleVariants);
    const exactResults = exactTitles.flatMap((title) => this.titleSearch.findExact(title));
    const fuzzyResults = this.titleSearch.search(bestName.title);
    const results = firstPerAnime([...exactResults, ...fuzzyResults]);
    return { query: bestName.title, results: results.slice(0, MAX_RESULTS) };
  }

  /** Most trustworthy first. */
  private seriesNames(folder: string, files: string[]): SeriesName[] {
    const parsedFolder = this.filenameParser.parse(folder);
    const isSeasonFolder = parsedFolder.animeTitle === null && parsedFolder.season !== null;

    const namedFolder = isSeasonFolder ? path.dirname(folder) : folder;
    const folderNames = this.namesFromFolder(namedFolder, parsedFolder.season);
    const fileName = this.nameFromFiles(files, parsedFolder.season);
    const names = fileName ? [fileName, ...folderNames] : folderNames;
    return names.filter((name) => ANY_LETTER.test(name.title));
  }

  /** The title most files have, unless every file has a different one. */
  private nameFromFiles(files: string[], folderSeason: number | null): SeriesName | null {
    const parsedFiles = files.map((file) => this.filenameParser.parse(file));
    const regularFiles = parsedFiles.filter((parsed) => parsed.episodeType === "regular");

    const filesByName = new Map<string, ParsedFilename[]>();
    for (const parsed of regularFiles) {
      const { animeTitle, season, year } = parsed;
      if (animeTitle !== null && ANY_LETTER.test(animeTitle)) {
        const key = JSON.stringify([animeTitle, season, year]);
        const sameName = filesByName.get(key) ?? [];
        sameName.push(parsed);
        filesByName.set(key, sameName);
      }
    }

    const groups = [...filesByName.values()];
    groups.sort((a, b) => b.length - a.length);
    const [largestGroup] = groups;
    const first = largestGroup?.[0];
    if (!largestGroup || !first || first.animeTitle === null) {
      return null;
    }
    // In "01 - The Start.mkv", "02 - The Middle.mkv", the titles are the episodes'.
    const isShared = largestGroup.length > 1 || regularFiles.length === 1;
    if (!isShared) {
      return null;
    }
    return { title: first.animeTitle, season: first.season ?? folderSeason, year: first.year };
  }

  private namesFromFolder(folder: string, season: number | null): SeriesName[] {
    const { animeTitle, year } = this.filenameParser.parse(folder);
    // anitomy drops parts of some bare titles ("Goblin Slayer II", "Attack on Titan").
    const untaggedName = path.basename(folder).replace(BRACKETED_TAG, " ").trim();
    const names: SeriesName[] = [{ title: untaggedName, season, year: null }];
    if (animeTitle !== null) {
      names.push({ title: animeTitle, season, year });
    }
    return names;
  }
}

/** Ways AniDB might write the title, most specific first. */
function titleVariants({ title, season, year }: SeriesName): string[] {
  const seasonMatch = TRAILING_SEASON.exec(title);
  const baseTitle = title.replace(TRAILING_SEASON, "");
  const seasonNumber = seasonMatch ? Number(seasonMatch[1]) : season;

  const variants: string[] = [];
  if (seasonNumber !== null && seasonNumber > 1) {
    variants.push(`${baseTitle} S${seasonNumber}`, `${baseTitle} Season ${seasonNumber}`, `${baseTitle} ${seasonNumber}`);
  }
  if (year !== null) {
    variants.push(`${baseTitle} ${year}`);
  }
  variants.push(title, baseTitle);
  return variants;
}

function firstPerAnime(results: SearchResult[]): SearchResult[] {
  const byAid = new Map<number, SearchResult>();
  for (const result of results) {
    if (!byAid.has(result.aid)) {
      byAid.set(result.aid, result);
    }
  }
  return [...byAid.values()];
}
