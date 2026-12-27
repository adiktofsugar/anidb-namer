import { reaction } from "mobx";
import { createSubscriber } from "svelte/reactivity";

/**
 * Makes MobX state reactive in Svelte: reading `current` in a component re-renders it when
 * the result of `read` changes.
 *
 * `read` has to touch everything it returns. `() => store.entries` misses edits to an
 * entry, because the array is still the same object; map to plain values instead.
 */
export function fromMobx<T>(read: () => T): { readonly current: T } {
  const subscribe = createSubscriber((update) => reaction(read, update));
  return {
    get current() {
      subscribe();
      return read();
    },
  };
}
