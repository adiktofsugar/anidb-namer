import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { _electron, type ElectronApplication, expect, type Page, test } from "@playwright/test";

const packageDir = path.resolve(import.meta.dirname, "..");
/** Tests an installed copy of the app instead of the local build. */
const installedExe = process.env.ANIDB_NAMER_EXE;
const isWindows = process.platform === "win32";
const isMac = process.platform === "darwin";
const isLinux = process.platform === "linux";
const showWindow = process.env.SHOW_WINDOW === "1";
const AID = 1;
const OTHER_AID = 2;

let tempDir: string;
let folder: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "anidb-namer-e2e-"));
  folder = path.join(tempDir, "shows");
  await fs.mkdir(folder);
  const cacheHome = path.join(tempDir, "cache");
  const { cacheVariable, appCacheDir } = cacheLocation(cacheHome);
  await seedAnimeCache(appCacheDir, AID, "Test Show");
  await seedAnimeCache(appCacheDir, OTHER_AID, "Unrelated Series");
  await seedTitleDump(appCacheDir);
  const appArgs = installedExe ? [] : [packageDir];
  // Electron has no headless mode of its own, and only Chromium's Linux build can run without a display.
  const displayArgs = isLinux && !showWindow ? ["--ozone-platform=headless"] : [];

  app = await _electron.launch({
    executablePath: installedExe,
    args: [...displayArgs, ...appArgs],
    env: { ...definedEnv(), [cacheVariable]: cacheHome },
  });
  await answerFolderDialog(folder);
  page = await app.firstWindow();
  // Drag events are lost, not queued, if the app hasn't mounted yet.
  await expect(page.getByRole("button", { name: "Choose folder" })).toBeVisible();
});

test.afterEach(async () => {
  await app?.close();
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

/** The environment variable that moves the app's cache under `cacheHome`, and where it ends up. */
function cacheLocation(cacheHome: string): { cacheVariable: string; appCacheDir: string } {
  if (isWindows) {
    return { cacheVariable: "LOCALAPPDATA", appCacheDir: path.join(cacheHome, "anidb-namer", "Cache") };
  }
  if (isMac) {
    // macOS has no variable for the cache alone, so the whole home folder moves.
    return { cacheVariable: "HOME", appCacheDir: path.join(cacheHome, "Library", "Caches", "anidb-namer") };
  }
  return { cacheVariable: "XDG_CACHE_HOME", appCacheDir: path.join(cacheHome, "anidb-namer") };
}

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

/** Without a fresh title dump, opening a folder would download AniDB's. */
async function seedTitleDump(appCacheDir: string): Promise<void> {
  const titles = `<animetitles>
    <anime aid="${AID}"><title type="main" xml:lang="en">Test Show</title></anime>
    <anime aid="${OTHER_AID}"><title type="main" xml:lang="en">Unrelated Series</title></anime>
  </animetitles>`;
  await fs.writeFile(path.join(appCacheDir, "anime-titles.xml.gz"), zlib.gzipSync(titles));
}

async function answerFolderDialog(picked: string): Promise<void> {
  await app.evaluate(({ dialog }, folderPath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folderPath] });
  }, picked);
}

/** Goes through the browser's own drag handling, because a scripted `File` has no path. */
async function drag(type: "dragEnter" | "dragOver" | "dragCancel" | "drop", paths: string[]): Promise<void> {
  const devtools = await page.context().newCDPSession(page);
  const data = { items: [], files: paths, dragOperationsMask: 7 };
  await devtools.send("Input.dispatchDragEvent", { type, x: 200, y: 200, data });
}

/** Repeats dragOver, as a real drag does, because a single one can get lost just after launch. */
async function dragOverWindow(paths: string[]): Promise<void> {
  await drag("dragEnter", paths);
  await expect(async () => {
    await drag("dragOver", paths);
    await expect(page.getByText("Drop a folder to open it")).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 5000 });
}

async function dropPaths(paths: string[]): Promise<void> {
  await dragOverWindow(paths);
  await drag("drop", paths);
  await expect(page.getByText("Drop a folder to open it")).toBeHidden();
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

test("suggests the anime from the filenames", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv", "[Group] Test Show - 02.mkv"]);
  await page.getByRole("button", { name: "Choose folder" }).click();
  await expect(page.getByText('Possible matches for "Test Show"')).toBeVisible();
  await expect(page.getByRole("button", { name: /^Rename/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Test Show" }).click();
  await page.getByRole("button", { name: "Rename 2 files" }).click();
  await expect(page.getByText("Renamed 2 files")).toBeVisible();
});

test("asks for the anime again when the folder changes", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv"]);
  await openFolder();
  const otherFolder = path.join(tempDir, "other");
  await fs.mkdir(otherFolder);
  await fs.writeFile(path.join(otherFolder, "Unrelated Series - 01.mkv"), "");

  await answerFolderDialog(otherFolder);
  await page.getByRole("button", { name: "Change folder" }).click();
  await expect(page.getByText('Possible matches for "Unrelated Series"')).toBeVisible();
  await expect(page.getByRole("heading", { name: "Test Show" })).toHaveCount(0);
});

test("keeps an anime that was looked up before the folder was opened", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv"]);
  await lookUp(AID, "Test Show");
  await page.getByRole("button", { name: "Choose folder" }).click();
  await expect(page.getByRole("button", { name: "Rename 1 file" })).toBeEnabled();
});

test("opens a dropped folder, but not a file", async () => {
  await writeEpisodes(["[Group] Test Show - 01.mkv"]);
  await dropPaths([path.join(folder, "[Group] Test Show - 01.mkv")]);
  await expect(page.getByRole("alert")).toHaveText("Drop a single folder.");

  await dropPaths([folder]);
  await expect(page.getByText(folder)).toBeVisible();
  await expect(page.getByText('Possible matches for "Test Show"')).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("hides the drop hint when a drag is abandoned", async () => {
  const hint = page.getByText("Drop a folder to open it");
  await dragOverWindow([folder]);
  await drag("dragCancel", [folder]);
  await page.mouse.move(300, 300);
  await expect(hint).toBeHidden();
});

test("goes back to the matches after picking the wrong one", async () => {
  await writeEpisodes(["Test Show - 01.mkv", "Test Show - 02.mkv"]);
  const wrongFolder = path.join(tempDir, "Unrelated Series");
  await fs.rename(folder, wrongFolder);
  await answerFolderDialog(wrongFolder);
  await page.getByRole("button", { name: "Choose folder" }).click();
  await page.getByRole("button", { name: "Unrelated Series" }).click();
  await expect(page.getByRole("heading", { name: "Unrelated Series" })).toBeVisible();

  await page.getByRole("button", { name: "Back to the list of matches" }).click();
  await expect(page.getByText('Possible matches for "Test Show"')).toBeVisible();
  await expect(page.getByRole("button", { name: /^Rename/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Test Show" }).click();
  await expect(page.getByRole("button", { name: "Rename 2 files" })).toBeEnabled();
});
