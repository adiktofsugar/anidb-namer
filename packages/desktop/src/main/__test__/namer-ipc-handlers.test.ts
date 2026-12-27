import type { IpcMain, IpcMainInvokeEvent } from "electron";
import { beforeEach, expect, it, vi } from "vitest";
import { FakeNamerApi, frieren } from "../../../../core/test/fixtures.ts";
import { PROGRESS_CHANNEL } from "../../ipc/namer-ipc.ts";
import { registerNamerIpc } from "../namer-ipc-handlers.ts";

type Handler = Parameters<IpcMain["handle"]>[1];

const handlers = new Map<string, Handler>();
const send = vi.fn();
let windowClosed: boolean;

beforeEach(() => {
  handlers.clear();
  send.mockClear();
  windowClosed = false;
  const ipcMain: Pick<IpcMain, "handle"> = {
    handle: (channel, handler) => {
      handlers.set(channel, handler);
    },
  };
  registerNamerIpc(ipcMain, new FakeNamerApi());
});

function call(channel: string, requestId: number, args: unknown[]): Promise<unknown> {
  const sender = { send, isDestroyed: () => windowClosed };
  // Only `sender` is used, and a real event can't be made outside Electron.
  const event = { sender } as unknown as IpcMainInvokeEvent;
  return handlers.get(channel)?.(event, requestId, args);
}

it("returns values and failures without throwing", async () => {
  expect(await call("namer:getAnime", 1, [frieren.aid])).toEqual({ ok: true, value: frieren });
  expect(await call("namer:getAnime", 2, [5])).toEqual({ ok: false, message: "AniDB has no anime with aid 5." });
});

it("sends rename progress tagged with the request", async () => {
  const entries = [
    { source: "/shows/a.mkv", episode: 1 },
    { source: "/shows/b.mkv", episode: 2 },
  ];
  const reply = await call("namer:applyRenames", 7, [entries, frieren]);

  expect(reply).toMatchObject({ ok: true, value: { renamed: [{ from: "/shows/a.mkv" }, { from: "/shows/b.mkv" }] } });
  expect(send.mock.calls).toEqual([
    [PROGRESS_CHANNEL, { requestId: 7, current: 1, total: 2 }],
    [PROGRESS_CHANNEL, { requestId: 7, current: 2, total: 2 }],
  ]);
});

it("finishes the rename if the window closes", async () => {
  windowClosed = true;
  const reply = await call("namer:applyRenames", 1, [[{ source: "/shows/a.mkv", episode: 1 }], frieren]);
  expect(reply).toMatchObject({ ok: true });
  expect(send).not.toHaveBeenCalled();
});
