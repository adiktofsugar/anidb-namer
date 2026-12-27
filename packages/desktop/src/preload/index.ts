import { contextBridge, ipcRenderer, webUtils } from "electron";
import {
  type DesktopBridge,
  NAMER_METHODS,
  namerChannel,
  PICK_FOLDER_CHANNEL,
  PROGRESS_CHANNEL,
} from "../ipc/namer-ipc.ts";

const bridge: DesktopBridge = {
  async invoke(method, requestId, args) {
    if (!NAMER_METHODS.includes(method)) {
      throw new Error(`Unknown method: ${method}`);
    }
    return ipcRenderer.invoke(namerChannel(method), requestId, args);
  },
  onProgress(listener) {
    ipcRenderer.on(PROGRESS_CHANNEL, (_event, progress) => listener(progress));
  },
  pickFolder: () => ipcRenderer.invoke(PICK_FOLDER_CHANNEL),
  pathForFile: (file) => webUtils.getPathForFile(file),
};

contextBridge.exposeInMainWorld("desktop", bridge);
