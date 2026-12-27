import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron, type ElectronApplication, expect, type Page, test } from "@playwright/test";

const packageDir = path.resolve(import.meta.dirname, "..");
/** Tests an installed copy of the app instead of the local build. */
const installedExe = process.env.ANIDB_NAMER_EXE;
const isWindows = process.platform === "win32";
const AID = 1;
const OTHER_AID = 2;

let tempDir: string;
let folder: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  test.skip(process.platform === "darwin", "macOS has no environment variable that moves the cache");

  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "anidb-namer-e2e-"));
  folder = path.join(tempDir, "shows");
  await fs.mkdir(folder);
  const cacheHome = path.join(tempDir, "cache");
  const appCacheDir = isWindows
    ? path.join(cacheHome, "anidb-namer", "Cache")
    : path.join(cacheHome, "anidb-namer");
  await seedAnimeCache(appCacheDir, AID, "Test Show");
  await seedAnimeCache(appCacheDir, OTHER_AID, "Unrelated Series");
  const cacheVariable = isWindows ? "LOCALAPPDATA" : "XDG_CACHE_HOME";
  const appToLaunch = installedExe ? { executablePath: installedExe } : { args: [packageDir] };

  app = await _electron.launch({
    ...appToLaunch,
    env: { ...definedEnv(), [cacheVariable]: cacheHome },
  });
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [picked] });
  }, folder);
  page = await app.firstWindow();
});

test.afterEach(async () => {
  await app?.close();
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

function definedEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[name] = value;
    }
  }
  return env;
}

/** A fresh cached response, in AniDB's shape, so the app never contacts AniDB. */
async function seedAnimeCache(appCacheDir: string, aid: number, title: string): Promise<void> {
  const episodeTitles = ["The Start", "The Middle", "The End"];
  const anime = {
    id: aid,
    episodeCount: episodeTitles.length,
    titles: [{ title, language: "en", type: "official" }],
    episodes: episodeTitles.map((episodeTitle, index) => ({
      id: index + 1,
      episodeNumber: String(index + 1),
      type: 1,
      titles: [{ title: episodeTitle, language: "en" }],
    })),
  };
  const animeDir = path.join(appCacheDir, "anime");
  await fs.mkdir(animeDir, { recursive: true });
  await fs.writeFile(path.join(animeDir, `${aid}.json`), JSON.stringify({ savedAt: Date.now(), value: anime }));
}

/** Each file's content is its original name, so a mixed-up rename is visible. */
async function writeEpisodes(names: string[]): Promise<void> {
  for (const name of names) {
    await fs.writeFile(path.join(folder, name), name);
  }
}

async function readFolder(): Promise<Record<string, string>> {
  const contents: Record<string, string> = {};
  for (const name of await fs.readdir(folder)) {
    contents[name] = await fs.readFile(path.join(folder, name), "utf8");
  }
  return contents;
}

async function lookUp(aid: number, title: string): Promise<void> {
  await page.getByRole("textbox", { name: "Anime" }).fill(String(aid));
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

async function openFolder(): Promise<void> {
  await page.getByRole("button", { name: "Choose folder" }).click();
  await expect(page.getByText(folder)).toBeVisible();
  await lookUp(AID, "Test Show");
}

test("renames files on disk when every episode matches", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv", "[Group] Test Show - 02.mkv", "[Group] Test Show - 03.mkv"]);
  await openFolder();
  await expect(page.getByRole("cell", { name: "Test Show - 02 - The Middle.mkv" })).toBeVisible();

  await page.getByRole("button", { name: "Rename 3 files" }).click();
  await expect(page.getByText("Renamed 3 files")).toBeVisible();

  expect(await readFolder()).toEqual({
    "Test Show - 01 - The Start.mkv": "[Group] Test Show - 01.mkv",
    "Test Show - 02 - The Middle.mkv": "[Group] Test Show - 02.mkv",
    "Test Show - 03 - The End.mkv": "[Group] Test Show - 03.mkv",
  });
});

test("won't rename anything when an episode is unknown", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv", "[Group] Test Show - 09.mkv"]);
  const before = await readFolder();
  await openFolder();

  await expect(page.getByText("episode 9 isn't in AniDB")).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename 2 files" })).toBeDisabled();
  expect(await readFolder()).toEqual(before);
});

test("matches the folder again when the anime changes", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv"]);
  await openFolder();
  await expect(page.getByRole("button", { name: "Rename 1 file" })).toBeEnabled();

  await lookUp(OTHER_AID, "Unrelated Series");
  await expect(page.getByText("No files here match this anime.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename 0 files" })).toBeDisabled();

  await lookUp(AID, "Test Show");
  await expect(page.getByRole("button", { name: "Rename 1 file" })).toBeEnabled();
});

test("lists the folder before an anime is chosen", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv"]);
  await page.getByRole("button", { name: "Choose folder" }).click();
  await expect(page.getByText("[Group] Test Show - 01.mkv")).toBeVisible();
});

test("leaves deselected files and other series alone", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv", "[Group] Test Show - NCOP1.mkv", "Something Else - 02.mkv"]);
  await openFolder();
  await expect(page.getByRole("checkbox", { name: "Rename Something Else - 02.mkv" })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Rename 2 files" })).toBeDisabled();

  await page.getByRole("button", { name: "Deselect files without a match" }).click();
  await page.getByRole("button", { name: "Rename 1 file" }).click();
  await expect(page.getByText("Renamed 1 file")).toBeVisible();

  expect(await readFolder()).toEqual({
    "Test Show - 01 - The Start.mkv": "[Group] Test Show - 01.mkv",
    "[Group] Test Show - NCOP1.mkv": "[Group] Test Show - NCOP1.mkv",
    "Something Else - 02.mkv": "Something Else - 02.mkv",
  });
});

test("renumbers files from the first one down", async () => {
  await writeEpisodes(["[Group] Test Show - 13.mkv", "[Group] Test Show - 14.mkv", "[Group] Test Show - 15.mkv"]);
  await openFolder();
  await expect(page.getByRole("button", { name: "Rename 0 files" })).toBeDisabled();

  await page.getByLabel("Episode for [Group] Test Show - 13.mkv").fill("1");
  await page.getByRole("button", { name: "Shift the files below by -12" }).click();
  await page.getByRole("button", { name: "Rename 3 files" }).click();
  await expect(page.getByText("Renamed 3 files")).toBeVisible();

  expect(await readFolder()).toEqual({
    "Test Show - 01 - The Start.mkv": "[Group] Test Show - 13.mkv",
    "Test Show - 02 - The Middle.mkv": "[Group] Test Show - 14.mkv",
    "Test Show - 03 - The End.mkv": "[Group] Test Show - 15.mkv",
  });
});
