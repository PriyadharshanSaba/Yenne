#!/bin/sh
# usage: extract_osm.sh PLANET_OR_COUNTRY.osm.pbf in|de|nz OUT.geojsonseq
# Everything that might be a store. The rules for each country decide later. Needs osmium-tool.
# Country files: download.geofabrik.de (asia/india, europe/germany, australia-oceania/new-zealand).
set -e
case $2 in
  in) set -- "$1" "$3" nwr/shop nwr/amenity ;;
  de) set -- "$1" "$3" nwr/shop=supermarket,convenience,kiosk,beverages,alcohol,wine nwr/amenity=fuel ;;
  nz) set -- "$1" "$3" nwr/shop=supermarket,alcohol,wine,beverages,convenience,general,grocery ;;
esac
in=$1 out=$2; shift 2
osmium tags-filter --overwrite -o "$out.osm.pbf" "$in" "$@"
osmium export --overwrite --geometry-types=point,polygon -f geojsonseq -o "$out" "$out.osm.pbf"
rm "$out.osm.pbf"
