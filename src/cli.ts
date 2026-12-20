import path from "node:path";
import { styleText } from "node:util";
import ProgressBar from "progress";
import { inject, injectable } from "tsyringe";
import type { Anime, PlanEntry } from "./anime.ts";
import { AnimePicker } from "./anime-picker.ts";
import { ArgsParser, type CliMode, USAGE } from "./args-parser.ts";
import { CandidateFileLister, naturalOrder } from "./candidate-file-lister.ts";
import { EpisodeOffset } from "./episode-offset.ts";
import { RenameExecutor } from "./rename-executor.ts";
import { type Plan, RenamePlanner } from "./rename-planner.ts";
import { ReviewPrompt } from "./review-prompt.ts";
import { FS, type FileSystem } from "./tokens.ts";

@injectable()
export class Cli {
  constructor(
    @inject(ArgsParser) private argsParser: ArgsParser,
    @inject(AnimePicker) private animePicker: AnimePicker,
    @inject(CandidateFileLister) private fileLister: CandidateFileLister,
    @inject(RenamePlanner) private planner: RenamePlanner,
    @inject(EpisodeOffset) private episodeOffset: EpisodeOffset,
    @inject(ReviewPrompt) private reviewPrompt: ReviewPrompt,
    @inject(RenameExecutor) private executor: RenameExecutor,
    @inject(FS) private fs: FileSystem,
  ) {}

  async run(argv: string[]): Promise<void> {
    const parsed = this.argsParser.parse(argv);
    if (parsed.kind === "help") {
      console.log(USAGE);
      return;
    }
    const { args } = parsed;

    // Check the files (and --eps counts) before touching AniDB, so mistakes fail fast.
    const files = await this.collectFiles(args.mode);
    const overridePlan = this.overridePlan(args.mode, files);

    const anime = await this.animePicker.pick(args.anime, { forceSearch: args.forceSearch });
    if (!anime) {
      console.log("Cancelled.");
      return;
    }

    const plan = overridePlan ?? this.planner.fromFolder(files, anime, this.epOffset(args.mode));
    this.reportSkipped(plan.skipped);
    if (args.mode.kind === "folder" && args.mode.epOffset === 0) {
      this.reportOffsetHint(plan.parsedEpisodes, anime);
    }
    if (plan.entries.length === 0) {
      console.log("No files matched this anime. Use --ep or --eps to pick files by hand.");
      return;
    }

    const finalEntries = await this.reviewPrompt.review(plan.entries, anime);
    if (!finalEntries) {
      console.log("Cancelled; nothing renamed.");
      return;
    }

    if (args.dryRun) {
      this.printPlan(finalEntries, anime);
      return;
    }
    await this.apply(finalEntries, anime);
  }

  private async collectFiles(mode: CliMode): Promise<string[]> {
    if (mode.kind === "folder") {
      const stat = await this.statOrThrow(mode.folder);
      if (!stat.isDirectory()) {
        throw new Error(`Not a folder: ${mode.folder} (use --ep to rename a single file)`);
      }
      return this.fileLister.list(mode.folder);
    }
    if (mode.kind === "single") {
      const file = path.resolve(mode.file);
      await this.requireFile(file);
      return [file];
    }
    return this.rangeFiles(mode.targets);
  }

  /** --ep / --eps plans don't depend on the anime; folder mode returns null. */
  private overridePlan(mode: CliMode, files: string[]): Plan | null {
    const [firstFile] = files;
    if (mode.kind === "single" && firstFile !== undefined) {
      return this.planner.fromSingle(firstFile, mode.episode);
    }
    if (mode.kind === "range") {
      return this.planner.fromRange(files, mode.range);
    }
    return null;
  }

  private epOffset(mode: CliMode): number {
    return mode.kind === "folder" ? mode.epOffset : 0;
  }

  /** --eps takes either a single folder or a list of files. */
  private async rangeFiles(targets: string[]): Promise<string[]> {
    const [first] = targets;
    if (targets.length === 1 && first !== undefined) {
      const stat = await this.statOrThrow(first);
      if (stat.isDirectory()) {
        return this.fileLister.list(first);
      }
    }
    const files = targets.map((target) => path.resolve(target));
    for (const file of files) {
      await this.requireFile(file);
    }
    files.sort(naturalOrder.compare);
    return files;
  }

  private async requireFile(file: string): Promise<void> {
    const stat = await this.statOrThrow(file);
    if (!stat.isFile()) {
      throw new Error(`Not a file: ${file}`);
    }
  }

  private async statOrThrow(target: string) {
    try {
      return await this.fs.stat(target);
    } catch {
      throw new Error(`No such file or folder: ${target}`);
    }
  }

  private reportSkipped(skipped: string[]): void {
    if (skipped.length === 0) {
      return;
    }
    console.log(styleText("yellow", `${skipped.length} file(s) don't look like this series and were left out:`));
    for (const file of skipped) {
      console.log(`  ${path.basename(file)}`);
    }
    console.log(styleText("dim", "  (use --ep / --eps to include them)"));
  }

  private reportOffsetHint(parsedEpisodes: number[], anime: Anime): void {
    const suggestion = this.episodeOffset.suggest(parsedEpisodes, anime);
    if (suggestion === null) {
      return;
    }
    const parsedLow = Math.min(...parsedEpisodes);
    const parsedHigh = Math.max(...parsedEpisodes);
    const anidbLow = anime.episodes[0]?.number;
    const anidbHigh = anime.episodes.at(-1)?.number;
    const message =
      `Parsed episodes ${parsedLow}-${parsedHigh} but AniDB has ${anidbLow}-${anidbHigh}; ` +
      `try --ep-offset=${suggestion}`;
    console.log(styleText("yellow", message));
  }

  private printPlan(entries: PlanEntry[], anime: Anime): void {
    console.log("Dry run; these renames would happen:");
    for (const entry of entries) {
      const target = this.planner.targetName(entry, anime);
      if (target === null) {
        continue;
      }
      console.log(`  ${path.basename(entry.source)} -> ${target}`);
    }
  }

  private async apply(entries: PlanEntry[], anime: Anime): Promise<void> {
    const bar = new ProgressBar("Renaming [:bar] :current/:total", { total: entries.length, width: 30 });
    const result = await this.executor.apply(entries, anime, () => bar.tick());

    console.log(styleText("green", `Renamed ${result.renamed.length} file(s).`));
    for (const { file, reason } of result.skipped) {
      console.log(styleText("yellow", `  skipped ${path.basename(file)}: ${reason}`));
    }
  }
}
