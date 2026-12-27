import "reflect-metadata";
import path from "node:path";
import { LocalNamerApi, registerDependencies } from "@anidb-namer/core";
import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { container } from "tsyringe";
import icon from "../../build/icon.png?asset";
import { PICK_FOLDER_CHANNEL } from "../ipc/namer-ipc.ts";
import { registerNamerIpc } from "./namer-ipc-handlers.ts";

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1000,
    height: 750,
    minWidth: 560,
    minHeight: 480,
    // Windows and macOS use the packaged app's own icon; Linux only has this one.
    icon,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // The page can rename files, so it must never be replaced by other content.
  const { webContents } = window;
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  webContents.on("will-navigate", (event) => {
    const isReload = event.url === webContents.getURL();
    if (!isReload) {
      event.preventDefault();
    }
  });

  const devServerUrl = process.env.ELECTRON_RENDERER_URL;
  if (devServerUrl && !app.isPackaged) {
    window.loadURL(devServerUrl);
  } else {
    window.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

async function pickFolder(): Promise<string | null> {
  const { filePaths } = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  return filePaths[0] ?? null;
}

registerDependencies(container);
registerNamerIpc(ipcMain, container.resolve(LocalNamerApi));
ipcMain.handle(PICK_FOLDER_CHANNEL, pickFolder);

app.whenReady().then(() => {
  createWindow();
  // macOS apps stay open with no windows; clicking the dock icon should bring one back.
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
