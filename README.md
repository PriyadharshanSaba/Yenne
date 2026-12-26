# Yenna

A compass that points to the nearest wine shop or MRP outlet. Karnataka first.

Static site, no server or build step. Everything in `docs/` is the app.

    npm start    # serve locally
    npm test     # maths and data checks

Phones only give a page GPS and compass access over **https**, so test on a phone from a deployed copy. Any static host works.

## Data

    pip install pyarrow shapely
    python3 scripts/fetch_overture.py raw              # Overture Maps places and boundaries
    scripts/fetch_osm.sh osm.json                      # OpenStreetMap shops
    python3 scripts/build_shops.py raw docs/data osm.json

`build_shops.py` keeps take-away liquor shops, drops bars, wineries and lookalikes, clips to the state,
removes town-centre default pins and merges duplicates. The OSM file is optional.

To add a state: pass its bounding box to `fetch_overture.py` and `fetch_osm.sh`, change `STATE` in
`build_shops.py`, and refit `declination` in `docs/geo.js`.

Credit required: © OpenStreetMap contributors (ODbL), Overture Maps Foundation (CDLA Permissive 2.0).
