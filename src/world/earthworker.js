// The worker of the trial walk on the Earth (?tierra=1, earth.js): the ground's (genworker.js) or, with ?job=route, the routes'
// (routeworker.js), just as they are, but with the Earth's land put in before they start. What the game says meanwhile waits for them.
// Only the trial makes it (three/terrain.js, route.js)
const waiting = [];
onmessage = e => waiting.push(e);
// (gen.js before anything else, as the two of them do: its cycle of imports with biomes.js and village.js only starts well from there)
// (and the leaves before that: satpixels.js mixes its crowns from them as it loads)
(await import('./earthdata.js')).evergreen((await import('../arte.js')).HOJAS);
await import('./gen.js');
const { LAND, latAt, lonAt } = await import('./earth.js'), { setLand } = await import('./biomes.js'), { setCoords } = await import('./planet.js');
setLand(LAND); setCoords(latAt, lonAt);
await (new URLSearchParams(location.search).get('job') === 'route' ? import('./routeworker.js') : import('./genworker.js'));
for (const e of waiting) onmessage(e);
