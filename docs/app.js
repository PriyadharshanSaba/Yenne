// Puts the parts together. Dependencies point inwards: platform and adapters know the application and domain, never the reverse.
import { BrowserStorage } from "./src/adapters/browser-storage.js?v=78a9a7ae";
import { JsonAreaRepository } from "./src/adapters/json-area-repository.js?v=1fc4b474";
import { JsonRegionRepository } from "./src/adapters/json-region-repository.js?v=4c3183fd";
import { JsonStoreRepository } from "./src/adapters/json-store-repository.js?v=a29b77e1";
import { Presenter } from "./src/adapters/presenter.js?v=cad17ea8";
import { FindStores } from "./src/application/find-stores.js?v=cf686458";
import { HiddenStores } from "./src/application/hidden-stores.js?v=4bafdfdd";
import { SearchAreas } from "./src/application/search-areas.js?v=8b9c7414";
import { AreaSearch } from "./src/platform/area-search.js?v=1efdfa9d";
import { Controller } from "./src/platform/controller.js?v=4212d969";
import { Dial } from "./src/platform/dial.js?v=9f087c67";
import { Screen } from "./src/platform/screen.js?v=7ab8e650";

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
