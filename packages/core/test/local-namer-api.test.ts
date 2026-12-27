import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { container } from "tsyringe";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalNamerApi } from "../src/api/local-namer-api.ts";
import { registerDependencies } from "../src/services/container.ts";
import { frieren } from "./fixtures.ts";

describe("LocalNamerApi", () => {
  let folder: string;
  let api: LocalNamerApi;

  beforeEach(async () => {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), "anidb-namer-api-"));
    registerDependencies(container);
    api = container.resolve(LocalNamerApi);
  });

  afterEach(async () => {
    await fs.rm(folder, { recursive: true });
  });

  async function touch(name: string) {
    await fs.writeFile(path.join(folder, name), "");
  }

  it("lists, plans, checks, and renames real files", async () => {
    await touch("Sousou no Frieren - 02.mkv");
    await touch("Sousou no Frieren - 01.mkv");
    await touch("Other Show - 01.mkv");
    await touch("notes.txt");

    const files = await api.listFolder(folder);
    expect(files.map((f) => path.basename(f))).toEqual([
      "Other Show - 01.mkv",
      "Sousou no Frieren - 01.mkv",
      "Sousou no Frieren - 02.mkv",
    ]);

    const plan = await api.planFolder(files, frieren, 0);
    expect(plan.files.map((f) => f.matchesSeries)).toEqual([false, true, true]);
    const seriesFiles = plan.files.filter((f) => f.matchesSeries);
    expect(seriesFiles.map((f) => f.episode)).toEqual([1, 2]);

    const firstSource = files[1] ?? "";
    expect(await api.existingPaths([firstSource, path.join(folder, "missing.mkv")])).toEqual([firstSource]);

    const progress: number[] = [];
    const result = await api.applyRenames(seriesFiles, frieren, (done) => progress.push(done));
    expect(result.renamed).toHaveLength(2);
    expect(progress).toEqual([1, 2]);
    const after = (await fs.readdir(folder)).sort();
    expect(after).toContain("Frieren Beyond Journey's End - 01 - Episode 1.mkv");
    expect(after).toContain("Frieren Beyond Journey's End - 02 - Episode 2.mkv");
  });
});
