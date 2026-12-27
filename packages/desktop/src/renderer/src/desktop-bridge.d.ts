import type { DesktopBridge } from "../../ipc/namer-ipc.ts";

declare global {
  interface Window {
    desktop: DesktopBridge;
  }
}
