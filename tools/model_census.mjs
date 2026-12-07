// tools/model_census.mjs — JazzTown CityLifer v3.00. Lane 1 gate: build every model in every decade headless and hold
// it to the Flight-of-the-Flightless HD standard — many real sub-parts per model (never a plain box standing in for a
// thing), every building and vehicle made of rounded/chamfered pieces, and a draw-call ceiling per model so detail
// never costs the frame. Prints one row per decade and CENSUS OK | CENSUS FAIL.
// Run: node --import ./tools/three_hook.mjs tools/model_census.mjs
import { ERAS } from '../live/js/eras.js';
import { census } from '../live/js/models.js';

const FLOORS = { 'building-R': 160, 'building-C': 160, 'building-I': 60, 'building-J': 180, construction: 120, lamp: 6, person: 30, musician: 38, car: 34, trolley: 60 };
const MAX_DRAWS = { 'building-R': 16, 'building-C': 16, 'building-I': 16, 'building-J': 16, construction: 10, lamp: 8, person: 6, musician: 7, car: 6, trolley: 6 };
const fails = [];
for (const era of ERAS) {
    const rows = census(era);
    const line = rows.map((r) => `${r.name.replace('building-', 'b')}:${r.parts}p/${(r.tris / 1000).toFixed(1)}kt/${r.draws}d`).join(' ');
    console.log(`${era.decade} ${era.label.padEnd(20)} ${line}`);
    for (const r of rows) {
        if (r.parts < (FLOORS[r.name] ?? 1)) fails.push(`${era.decade} ${r.name} has ${r.parts} parts < ${FLOORS[r.name]}`);
        if (r.draws > (MAX_DRAWS[r.name] ?? 99)) fails.push(`${era.decade} ${r.name} costs ${r.draws} draws > ${MAX_DRAWS[r.name]}`);
    }
}
if (fails.length) { console.log('CENSUS FAIL ' + fails.length + '\n  ' + fails.slice(0, 20).join('\n  ')); process.exit(1); }
console.log(`CENSUS OK ${ERAS.length} decades x 10 models`);
