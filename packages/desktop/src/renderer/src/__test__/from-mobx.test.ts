import { getObserverTree, observable, runInAction } from "mobx";
import { flushSync } from "svelte";
import { toStore } from "svelte/store";
import { expect, it } from "vitest";
import { fromMobx } from "../from-mobx.ts";

it("updates Svelte when MobX state changes, and stops when unused", async () => {
  const state = observable({ count: 1 });
  const doubled = fromMobx(() => state.count * 2);
  const seen: number[] = [];

  // `toStore` reads the getter inside a Svelte effect, as a component would.
  const unsubscribe = toStore(() => doubled.current).subscribe((value) => seen.push(value));
  flushSync();
  runInAction(() => {
    state.count = 2;
  });
  flushSync();
  expect(seen).toEqual([2, 4]);

  unsubscribe();
  await Promise.resolve();
  expect(getObserverTree(state, "count").observers).toBeUndefined();
  runInAction(() => {
    state.count = 3;
  });
  flushSync();
  expect(seen).toEqual([2, 4]);
});
