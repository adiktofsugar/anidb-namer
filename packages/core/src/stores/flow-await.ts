/**
 * Typed `yield` for MobX flows. A bare `yield promise` is typed `any`; delegating with
 * `yield*` lets TypeScript infer the resolved value:
 *
 *   const anime = yield* flowAwait(this.api.getAnime(aid));
 */
export function* flowAwait<T>(promise: Promise<T>): Generator<Promise<T>, T, T> {
  return yield promise;
}
