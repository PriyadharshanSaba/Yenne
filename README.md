# Yenna

A compass that points to the nearest wine shop or MRP outlet, anywhere in India.

Static site, no server or build step. Everything in `docs/` is the app.

    npm start    # serve locally
    npm test     # maths and data checks

Phones only give a page GPS and compass access over **https**, so test on a phone from a deployed copy. Any static host works.

## Data

    pip install pyarrow duckdb shapely
    python3 scripts/fetch_overture.py raw              # Overture Maps places and boundaries
    scripts/fetch_osm.sh osm                           # OpenStreetMap shops; run again to fill gaps
    python3 scripts/mine_nearby.py raw data/nearby-india.json
    python3 scripts/build_shops.py raw docs/data osm/*.json
    npm test

| File | What it does |
| --- | --- |
| `scripts/rules.py` | Decides from a name, map category and state whether something is a take-away liquor shop. Drops bars, wineries, cafes, country-liquor shops and lookalikes |
| `scripts/build_shops.py` | Applies the rules, drops town-centre default pins, merges duplicates, writes `docs/data/` |
| `scripts/mine_nearby.py` | Finds shops no map lists because a neighbour gives them as a landmark in its address |
| `scripts/build_official.py` | Turns state government lists into `data/official-shops.json` |
| `data/added-shops.json` | Shops people told us about. Always kept. Add one here and rebuild |
| `data/nearby-shops.json` | Karnataka's landmark shops, checked by hand |

Each shop has a kind: `shop`, `msil`, `unconfirmed` (weak evidence, or a neighbour's position) or `approx` (known only by locality, so the app searches the map instead of giving directions).

**State lists.** Tamil Nadu uses only TASMAC's own list of open shops, so other map entries there are left out. Chhattisgarh's list (CSMCL) names localities without positions; about 4 in 10 could be placed with certainty. Kerala's list fills in Bevco outlets missing from the map. We found no usable list for the other states.

**Dry states.** Bihar, Gujarat, Nagaland and Mizoram are in `DRY` in `rules.py`. Nothing is listed there and the app says so. If a law changes, edit that line and rebuild.

Compass correction in `docs/geo.js` is fitted for mid-2027; refit it every few years.

Credit required: © OpenStreetMap contributors (ODbL), Overture Maps Foundation (CDLA Permissive 2.0), TASMAC and TNGIS via [Reclaim Chennai's TASMAC Ledger](https://github.com/reclaimchennai/tasmac-ledger) (MIT, copy of the notice in `data/TASMAC-LICENSE`), CSMCL, Kerala State Beverages Corporation.
