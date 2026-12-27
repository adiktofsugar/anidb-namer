import type { RenameSessionStore } from "@anidb-namer/core/stores";
import path from "pathe";

/** What the file list shows for one file. */
export interface FileRow {
  source: string;
  name: string;
  episode: number | null;
  isSelected: boolean;
  newName: string | null;
  /** Reasons this file blocks renaming. Always empty for deselected files. */
  errors: string[];
  /** Shown instead of a new name when a deselected file has none. */
  note: string;
}

export function fileRows(session: RenameSessionStore): FileRow[] {
  const knownEpisodes = new Set(session.anime?.episodes.map((episode) => episode.number));
  return session.entries.map((entry, index) => {
    const { source, episode, isSelected, matchesSeries } = entry;
    const problems = session.problems.get(source) ?? [];
    const errors = problems.map((problem) => problem.message);
    if (isSelected && episode === null) {
      errors.push("No matching episode");
    }
    const isUnknownEpisode = episode !== null && !knownEpisodes.has(episode);
    const note = matchesSeries && isUnknownEpisode ? `No episode ${episode}` : "Won't be renamed";
    const newName = session.targetFor(index)?.name ?? null;
    return { source, name: path.basename(source), episode, isSelected, newName, errors, note };
  });
}

export function countFiles(count: number): string {
  return count === 1 ? "1 file" : `${count} files`;
}
