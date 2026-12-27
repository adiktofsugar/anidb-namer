import { beforeEach, expect, it, vi } from "vitest";
import type { DesktopBridge, ProgressEvent } from "../../../ipc/namer-ipc.ts";
import { IpcNamerApi } from "../ipc-namer-api.ts";

let replies: Map<number, (reply: never) => void>;
let emitProgress: (event: ProgressEvent) => void;
let api: IpcNamerApi;

beforeEach(() => {
  replies = new Map();
  const bridge: Pick<DesktopBridge, "invoke" | "onProgress"> = {
    invoke: (_method, requestId) => new Promise((resolve) => replies.set(requestId, resolve)),
    onProgress: (listener) => {
      emitProgress = listener;
    },
  };
  api = new IpcNamerApi(bridge);
});

function reply(requestId: number, value: unknown): void {
  replies.get(requestId)?.(value as never);
}

it("sends progress to the call it belongs to, until that call settles", async () => {
  const first = vi.fn();
  const second = vi.fn();
  const firstSearch = api.searchTitles("a", first);
  const secondSearch = api.searchTitles("b", second);

  emitProgress({ requestId: 2, current: 5, total: null });
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledWith(5, null);

  reply(2, { ok: true, value: [] });
  await secondSearch;
  emitProgress({ requestId: 2, current: 6, total: null });
  expect(second).toHaveBeenCalledTimes(1);

  reply(1, { ok: true, value: [] });
  expect(await firstSearch).toEqual([]);
});

it("rejects with the original message", async () => {
  const lookup = api.getAnime(5);
  reply(1, { ok: false, message: "AniDB has no anime with aid 5." });
  await expect(lookup).rejects.toThrow(/^AniDB has no anime with aid 5\.$/);
});
