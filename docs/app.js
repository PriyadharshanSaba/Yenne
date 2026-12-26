// Puts the parts together. Dependencies point inwards: platform and adapters know the application and domain, never the reverse.
import { BrowserStorage } from "./src/adapters/browser-storage.js?v=78a9a7ae";
import { JsonAreaRepository } from "./src/adapters/json-area-repository.js?v=1fc4b474";
import { JsonRegionRepository } from "./src/adapters/json-region-repository.js?v=573bf113";
import { JsonStoreRepository } from "./src/adapters/json-store-repository.js?v=e87bfa71";
import { Presenter } from "./src/adapters/presenter.js?v=8e61aab7";
import { FindStores } from "./src/application/find-stores.js?v=db635366";
import { HiddenStores } from "./src/application/hidden-stores.js?v=4bafdfdd";
import { SearchAreas } from "./src/application/search-areas.js?v=8b9c7414";
import { AreaSearch } from "./src/platform/area-search.js?v=1efdfa9d";
import { Controller } from "./src/platform/controller.js?v=f38f1e1e";
import { Dial } from "./src/platform/dial.js?v=9912dd2e";
import { Screen } from "./src/platform/screen.js?v=e84a8eae";

async function fetchJson(path) {
  const response = await fetch(`data/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

const regionRepository = new JsonRegionRepository(fetchJson);
const storeRepository = new JsonStoreRepository(fetchJson, regionRepository);
const areaRepository = new JsonAreaRepository(fetchJson);
const hiddenStores = new HiddenStores(new BrowserStorage("yenne."));
const screen = new Screen();

const controller = new Controller({
  findStores: new FindStores({ storeRepository, regionRepository, hiddenStores }),
  hiddenStores, screen, presenter: new Presenter(), dial: new Dial(), clock: () => new Date(),
});
controller.useAreaSearch(new AreaSearch({
  searchAreas: new SearchAreas(areaRepository), areaRepository,
  onChoose: area => controller.chooseArea(area), onError: text => screen.say(text),
}));

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
