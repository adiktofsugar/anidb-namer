import "reflect-metadata";
import { NAMER_API } from "@anidb-namer/core/shared";
import { AnimeStore, RenameSessionStore } from "@anidb-namer/core/stores";
import { mount } from "svelte";
import { container } from "tsyringe";
import App from "./App.svelte";
import { IpcNamerApi } from "./ipc-namer-api.ts";

const target = document.getElementById("app");
if (!target) {
  throw new Error("index.html has no #app element");
}

const windowContainer = container.createChildContainer();
windowContainer.register(NAMER_API, { useValue: new IpcNamerApi(window.desktop) });

mount(App, {
  target,
  props: {
    animeStore: windowContainer.resolve(AnimeStore),
    session: windowContainer.resolve(RenameSessionStore),
    pickFolder: window.desktop.pickFolder,
  },
});
