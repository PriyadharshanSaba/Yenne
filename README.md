# Yenne

A compass that points to the nearest open store selling alcohol. In India that is a wine shop or MRP outlet; in Germany also supermarkets, drinks stores, kiosks and petrol stations; in New Zealand bottle stores and supermarkets.

Where every piece of data comes from, and how sure we are of it: [DATA-SOURCES.md](DATA-SOURCES.md).

Late at night it points to the nearest one still open and says the rest seem closed. **View all nearby stores** lists the closed ones too, for anyone who wants to try their luck.

Static site, no server or build step. Everything in `docs/` is the app.

    npm start    # serve locally
    npm run stamp && npm test
    python3 -m unittest discover test    # the data pipeline; needs npm install once

Phones only give a page GPS and compass access over **https**, so test on a phone from a deployed copy. Any static host works.

## How the app is built

`docs/src/` has four layers. Each knows only the ones above it in this table, and a test checks that.

| Layer | What is in it |
| --- | --- |
| `domain` | The things and their rules: `Store`, `OpeningHours`, `Region`, `Country`, `Location`, `CalendarDay`, `Area`. No browser code |
| `application` | What the app does: `FindStores`, `SearchAreas`, `HiddenStores` |
| `adapters` | Turns files into entities (`Json…Repository`) and results into words (`Presenter`) |
| `platform` | The browser: compass, GPS, dial, screen, taps |

`docs/app.js` puts them together. A `Store` has a name, type, location, area, city, state (and through it the country), address, certainty and opening hours, and answers `statusAt(moment)`.

Stores are cut into map tiles (`docs/data/stores/`), so a phone loads only what is near it. Tiles it has seen work offline.

## Opening hours

Each store's hours carry how we know them:

| Basis | Meaning | In the app |
| --- | --- | --- |
| `listed` | Published for this store on OpenStreetMap | "Open until 22:00" |
| `usual` | Germany and New Zealand, none listed: when at least 3 in 4 stores of the same brand, or of the same kind in that state, are open | "Likely open until 22:00" |
| `permitted` | India, none listed: the hours the state allows | "Likely open until 10 PM" |
| `unverified` | The same, but we found no published rule for the state: a cautious guess, and the app says so | "Likely open until 8 PM" |

The rules of each state or council are in `data/regions/`, with how strong each is. In New Zealand the council's limit always cuts a store's hours. Where sources disagree the narrower hours are used. They were checked in December 2026 from reports and summaries, mostly not from the legal texts. When a law changes, edit a line there and run `python3 -m pipeline.update_rules`.

On a dry day the compass turns gray, the mug is crossed out and the screen names the day and says when stores open again. Dry days and public holidays that fall on a fixed date or follow Easter are known. Dry days that a state announces year by year (elections, festivals on the lunar calendar) are not.

Outside the countries covered, the compass gives way to a message that says where Yenne works. The borders are drawn about 2 km wide, so nobody inside is turned away by a rough GPS fix.

## Data

Once: `pip install pyarrow duckdb shapely && npm install`, and install `osmium-tool` (`apt install osmium-tool` or `brew install osmium-tool`). Then, whenever the data should be fresh:

    python3 -m pipeline.refresh

It downloads what is newer (Geofabrik's OpenStreetMap files, the latest Overture release, the government lists), builds in a temporary copy, compares, tests, and only then updates the project. A failed run changes nothing but `raw/`, `osm/` and `reports/`. It stops when a region loses more than 5% of its stores, which usually means a broken source. Every store that opened, closed, moved or changed its hours is in `reports/<date>.csv`. It never commits or pushes: read the report, then do that yourself.

To run it on a schedule, for example Sundays at 9:10, add this with `crontab -e`:

    10 9 * * 0  cd /path/to/yenne && mkdir -p reports && PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin python3 -m pipeline.refresh >> reports/refresh.log 2>&1

The laws, holidays and dry days in `data/regions/` are not refreshed. Those need a person.

The build writes `data/yenne.sqlite`, the database with every country, rule, store, opening time and area, and then exports `docs/data/` from it for the phones. `python3 -m pipeline.export` repeats only the export. To look inside:

    sqlite3 data/yenne.sqlite "select name, city, opens, closes from store_hours where region = 'NZ-wellington' and day = 5 limit 10"

| File | What it does |
| --- | --- |
| `pipeline/refresh.py`, `changes.py` | Collects everything again, and says what changed |
| `pipeline/sources/official_lists.py` | Downloads the government lists |
| `pipeline/entities.py` | `Store`, `OpeningHours`, `Area` and the rest |
| `pipeline/database.py`, `export.py` | The database, and the app's files made from it |
| `pipeline/mapped_stores.py`, `usual_hours.py` | Shared by Germany and New Zealand: stores from map tags, and hours for those that list none |
| `pipeline/india/shop_rules.py` | Decides from a name, map category and state whether something is a take-away liquor shop. Drops bars, wineries, cafes, country-liquor shops and lookalikes |
| `pipeline/india/candidates.py`, `duplicates.py` | Gather shops from every source, then merge the ones that are the same |
| `pipeline/india/mine_nearby.py` | Finds shops no map lists because a neighbour gives them as a landmark in its address |
| `pipeline/india/build_official.py` | Turns state government lists into `data/official-shops.json` |
| `pipeline/germany/store_rules.py`, `new_zealand/store_rules.py` | Decide from map tags what sells alcohol, and where New Zealand's licensing trusts rule supermarkets out |
| `pipeline/sources/opening_hours.mjs` | Turns OpenStreetMap opening hours into a plain week |
| `data/added-shops.json` | Shops people told us about. Always kept. Add one here and rebuild |
| `data/nearby-shops.json` | Karnataka's landmark shops, checked by hand |

**State lists.** Tamil Nadu uses only TASMAC's own list of open shops, so other map entries there are left out. Chhattisgarh's list (CSMCL) names localities without positions; about 4 in 10 could be placed with certainty. Kerala's list fills in Bevco outlets missing from the map. We found no usable list for the other states.

**Dry states.** Bihar, Gujarat, Nagaland and Mizoram are in `DRY` in `shop_rules.py`. Nothing is listed there and the app says so. If a law changes, edit that line and rebuild.

Compass correction in `docs/src/domain/heading.js` is fitted for mid-2027; refit it every few years.

Credit required: © OpenStreetMap contributors (ODbL), Overture Maps Foundation (CDLA Permissive 2.0), TASMAC and TNGIS via [Reclaim Chennai's TASMAC Ledger](https://github.com/reclaimchennai/tasmac-ledger) (MIT, copy of the notice in `data/TASMAC-LICENSE`), CSMCL, Kerala State Beverages Corporation.
