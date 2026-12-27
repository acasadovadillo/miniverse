#!/bin/sh
# Writes src/world/cityroads.js (tools/city/roads.mjs), without Node and without a browser: JavaScriptCore's shell. Some seconds.
cd "$(dirname "$0")/../.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc; F=src/world/cityroads.js; S=$(mktemp -t shim) && O=$(mktemp -t roads) || exit 1
echo 'globalThis.URLSearchParams = class { get() { return null; } }; globalThis.performance = { now: () => preciseTime() * 1000 }; globalThis.printErr = debug;' > "$S"
printf 'export const GATES = [];\nexport const CITY_ROADS = [];\n' > "$F"
nice -n 10 "$JSC" "$S" -m tools/city/roads.mjs > "$O" && [ -s "$O" ] && cp "$O" "$F" && wc -c "$F"
rm -f "$S" "$O"
