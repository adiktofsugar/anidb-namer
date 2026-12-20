import path from "node:path";
import { styleText } from "node:util";
import { inject, injectable } from "tsyringe";
import type { Anime, PlanEntry } from "./anime.ts";
import { Prompter } from "./prompter.ts";
import { type PlanProblems, RenamePlanner } from "./rename-planner.ts";

type ReviewChoice = { action: "edit"; index: number } | { action: "apply" } | { action: "cancel" };

/**
 * Shows every planned rename and lets the user fix episode numbers until they apply or cancel.
 * Returns the final entries, or null if cancelled.
 */
@injectable()
export class ReviewPrompt {
  constructor(
    @inject(RenamePlanner) private planner: RenamePlanner,
    @inject(Prompter) private prompter: Prompter,
  ) {}

  async review(initialEntries: PlanEntry[], anime: Anime): Promise<PlanEntry[] | null> {
    const entries = initialEntries.map((entry) => ({ ...entry }));
    let cursor = 0;

    while (true) {
      const problems = await this.planner.findProblems(entries, anime);
      const choice = await this.choose(entries, anime, problems, cursor);

      if (choice.action === "cancel") {
        return null;
      }
      if (choice.action === "apply") {
        const allProblems = [...problems.values()].flat();
        const hasDuplicates = allProblems.some((problem) => problem.kind === "duplicate-target");
        if (hasDuplicates) {
          console.log(styleText("red", "Two or more files would get the same name; fix those (marked ⚠) first."));
          continue;
        }
        return entries;
      }

      cursor = choice.index;
      const entry = entries[choice.index];
      if (entry) {
        entry.episode = await this.askEpisode(entry);
      }
    }
  }

  private async choose(
    entries: PlanEntry[],
    anime: Anime,
    problems: PlanProblems,
    cursor: number,
  ): Promise<ReviewChoice> {
    const entryChoices = entries.map((entry, index) => {
      const original = path.basename(entry.source);
      const target = this.planner.targetName(entry, anime);
      const entryProblems = problems.get(entry.source) ?? [];
      const marker = entryProblems.length > 0 ? "⚠ " : "  ";
      const missingText = entry.episode === null ? "(no episode)" : `(no episode ${entry.episode})`;
      const targetText = target ?? styleText("dim", missingText);
      const value: ReviewChoice = { action: "edit", index };
      return {
        title: `${marker}${original} -> ${targetText}`,
        description: entryProblems.map((problem) => problem.message).join("; ") || undefined,
        value,
      };
    });
    const applyChoice: ReviewChoice = { action: "apply" };
    const cancelChoice: ReviewChoice = { action: "cancel" };
    const choices = [
      ...entryChoices,
      { title: styleText("green", "✔ Apply renames"), value: applyChoice },
      { title: styleText("red", "✖ Cancel"), value: cancelChoice },
    ];

    const terminalRows = process.stdout.rows ?? 24;
    const choice = await this.prompter.ask<ReviewChoice>({
      type: "select",
      message: "Select a file to change its episode, or apply",
      choices,
      initial: cursor,
      // Supported by prompts' select, though @types/prompts doesn't list it.
      optionsPerPage: Math.max(5, terminalRows - 4),
      hint: "↑/↓ to move, enter to select",
    });
    return choice ?? cancelChoice;
  }

  private async askEpisode(entry: PlanEntry): Promise<number | null> {
    const filename = path.basename(entry.source);
    const answer = await this.prompter.ask<string>({
      type: "text",
      message: `Episode for ${filename} (blank to leave it out)`,
      initial: entry.episode === null ? "" : String(entry.episode),
      validate: (text: string) => text.trim() === "" || /^[1-9]\d*$/.test(text.trim()) || "Enter an episode number",
    });
    // Escape keeps the old value.
    if (answer === null) {
      return entry.episode;
    }
    const trimmed = String(answer).trim();
    return trimmed === "" ? null : Number(trimmed);
  }
}
