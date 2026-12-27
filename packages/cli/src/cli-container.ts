import { LocalNamerApi, NAMER_API, registerDependencies } from "@anidb-namer/core";
import { container, type DependencyContainer } from "tsyringe";

/**
 * The container for one CLI run. Services are registered on the root container; the run
 * gets a child container so its stores (container-scoped) are its own, and `NAMER_API`
 * points straight at the Node-side services.
 */
export function createCliContainer(): DependencyContainer {
  registerDependencies(container);
  const runContainer = container.createChildContainer();
  runContainer.register(NAMER_API, { useFactory: (c) => c.resolve(LocalNamerApi) });
  return runContainer;
}
