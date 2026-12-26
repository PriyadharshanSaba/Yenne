#!/bin/sh
# usage: fetch_osm.sh OUT.json
# Every shop=alcohol / shop=wine on OpenStreetMap in a box around Karnataka.
# build_shops.py clips it to the state. The public servers are often busy, so try each in turn.
Q='[out:json][timeout:50];nwr["shop"~"^(alcohol|wine)$"](11.5,74.0,18.5,78.65);out center tags;'
for h in ${HOSTS:-overpass.kumi.systems overpass-api.de overpass.kumi.systems}; do
  curl -fsS --max-time 55 "https://$h/api/interpreter" --data-urlencode "data=$Q" -o "$1" && exit 0
  sleep 3
done
exit 1
