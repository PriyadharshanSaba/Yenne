# Yenne

- The name is **Yenne**, with an e at the end, everywhere. A test checks it.
- Commits and pull requests: never credit Claude. No `Co-Authored-By` line, no session link, no "Generated with" line, and don't use Claude as the commit author. The author is the repository owner.
- Never commit or push on your own. Finish the work locally, show it, and wait for the owner to say when to commit and when to push.
- `docs/` is the live site (GitHub Pages, `main` branch). A push to `main` goes live.
- Keep the UI minimal and neutral: black, white and gray only, essential information only.
- After editing anything in `docs/`, run `npm run stamp` then `npm test`. It stops phones mixing old and new files.

## How the app is built

Clean architecture and clean code, after Robert C. Martin. Keep it that way with every change.

**Everything real is a class object.** A store is a `Store`, never a loose dictionary or array. It has a name, type, location, address, area, city, region (and through it the country), certainty and opening hours, and it answers questions about itself, such as `statusAt(moment)`. The same goes for `OpeningHours`, `Location`, `Region`, `Country`, `CalendarDay` and `Area`. The Python side has the matching classes in `pipeline/entities.py`. Country, city and area are always worked out from the location, never typed in.

**The app, `docs/src/`.** Four layers. A layer may import only from itself and the ones above it; `test/architecture.test.mjs` fails otherwise.

1. `domain`: the entities and their rules. Pure: no browser, files, network or display text.
2. `application`: use cases (`FindStores`, `SearchAreas`, `HiddenStores`). They get what they need passed in.
3. `adapters`: JSON files into entities, results into words (`Presenter`).
4. `platform`: compass, GPS, screen, taps.

`docs/app.js` is the only place that creates and connects them.

**The data, `pipeline/`.** Raw sources, then stores, then the database, then the app's files:

- `data/yenne.sqlite` is the one home of all data. Only `pipeline/build.py` writes it, and `pipeline/update_rules.py` when only a rule in `data/regions` changed.
- `docs/data/` is exported from it (`python3 -m pipeline.export`). Never edit those files by hand; a test compares them with the database.
- Laws are data, not code: opening limits, dry days, holidays and their exceptions are in `data/regions/<country>.json`. No `if country == ...` in the app.
- What counts as a store is code, in each country's own package (`shop_rules.py` or `store_rules.py`).

**Opening hours carry how we know them**: `listed`, `usual`, `permitted` or `unverified`. Never show a guess as a fact, and never fill a gap without the right basis.

**Clean code.** Small functions that do one thing, names that say what they mean, no copied logic, comments only for the why. New behaviour comes with a test.

**To add a country**: rules in `data/regions/xx.json`; a package `pipeline/<country>/` with its store rules and `build_stores`; an entry in `BUILDERS` (`build.py`), `TILE` (`export.py`), `BOXES` (`fetch_overture.py`) and `extract_osm.sh`; its area file in `json-area-repository.js`; a magnetic fit in `heading.js`; tests in `data.test.mjs`; and a section in `DATA-SOURCES.md`.

**Whenever data or a rule changes, update `DATA-SOURCES.md`**: source, date, licence, and how sure we are.
