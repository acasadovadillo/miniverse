#!/bin/sh
# Writes src/world/placesdata.js: the hamlets of the Earth and the roads between them (tools/places.mjs). To be run again whenever the land,
# the towns (towns.js), the sites or the landmarks (roads.js LANDMARKS) change, and then tools/homeroads.sh. A hamlet that moves takes its
# houses with it: never once the world has been published. Some minutes. Without Node and without a browser: JavaScriptCore's shell.
# Usage: sh tools/places.sh            both
#        sh tools/places.sh roads      only the roads, the hamlets where they are
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
[ -x "$JSC" ] || { echo "no $JSC"; exit 1; }
F=src/world/placesdata.js; S=$(mktemp -t shim) && O=$(mktemp -t places) || exit 1
echo 'globalThis.URLSearchParams = class { get() { return null; } }; globalThis.performance = { now: () => preciseTime() * 1000 }; globalThis.printErr = debug;' > "$S"
run() { nice -n 15 "$JSC" "$S" -m tools/places.mjs -- "$1" > "$O" && [ -s "$O" ] && cp "$O" "$F" && wc -c "$F"; }
if [ "$1" != roads ]; then
  printf "export const HAMLETS = '';\nexport const ROADS = [];\n" > "$F"   # (the land as it is, without the level ground of the last time)
  run hamlets || exit 1
fi
run roads
rm -f "$S" "$O"
