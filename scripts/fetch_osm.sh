#!/bin/sh
# usage: fetch_osm.sh OUT_DIR
# Liquor shops on OpenStreetMap across India, one file per area. build_shops.py clips to the country.
# The public servers turn requests away when busy, so this keeps asking for whatever is still missing.
# Run it again to fill gaps: finished areas are skipped. Delete a file to refresh it.
mkdir -p "$1"; cd "$1" || exit 1
HOSTS=${HOSTS:-overpass.kumi.systems overpass-api.de}; TRIES=${TRIES:-40}
for try in $(seq "$TRIES"); do
  missing=0
  while read -r n b; do
    [ -s "$n.json" ] && continue
    missing=1
    # Karnataka's MRP outlets are often tagged as bars or plain shops, so look by name there too
    x=; [ "$n" = karnataka ] && x="nwr[\"name\"~\"wines|wine shop|wine store|liquor|spirit|MRP|MSIL|brandy\",i][~\"^(shop|amenity)\$\"~\".\"]($b);"
    for h in $HOSTS; do
      curl -fsS --max-time 100 "https://$h/api/interpreter" -o "$n.tmp" 2>/dev/null \
        --data-urlencode "data=[out:json][timeout:90];(nwr[\"shop\"~\"^(alcohol|wine)\$\"]($b);$x);out center tags;" \
        && grep -q '"elements"' "$n.tmp" && ! grep -q '"remark"' "$n.tmp" && mv "$n.tmp" "$n.json" && echo "$n: $(grep -c '"type":' "$n.json")" && break
    done
    sleep 5
  done <<AREAS
kerala 8,74.5,12.9,77.4
karnataka 11.5,74,18.5,78.6
andhra 12.6,78.4,16,80.5
telangana 15.8,77,19.9,81.5
coast 16,81.5,20,87
goa 14.8,73.5,15.9,74.5
maharashtra 15.6,72.5,22.1,77
vidarbha 18.5,77,22,81
central 20,81,24.5,84.5
mp 22,74,26.9,81
rajasthan 23,69.4,30.2,76
up 24,77,30.5,81
upeast 23.5,81,28.6,84.7
punjab 28,73.8,32.6,77.5
hills 28.5,77,37,81.1
bengal 21.4,84.5,27.3,89.9
northeast 21.9,89.7,29.5,97.5
daman 20,72.6,20.8,73.3
diu 20.6,70.8,20.8,71.1
islands 6.7,71.8,14,74
andaman 6.5,92,14,94.3
pondicherry 10.8,79.5,12.1,80
AREAS
  [ "$missing" = 0 ] && exit 0
done
exit 1
