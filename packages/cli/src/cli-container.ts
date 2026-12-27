import { LocalNamerApi, NAMER_API, registerDependencies } from "@anidb-namer/core";
import type { DependencyContainer } from "tsyringe";

/** The CLI runs in Node, so the stores' `NAMER_API` can be the services themselves. */
export function registerCliDependencies(container: DependencyContainer): void {
  registerDependencies(container);
  container.register(NAMER_API, { useToken: LocalNamerApi });
}
