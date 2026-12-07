// tools/sim_check.mjs — JazzTown CityLifer, Lane 1: the city sim's own century self-check, headless in Node
// (grows, finite books, every decade, every event, save round trip). Prints SIM-CHECK OK {json} | SIM-CHECK FAIL.
import { selfCheck, VERSION } from '../live/js/sim.js';
const t0 = Date.now(), r = selfCheck();
console.log((r.ok ? 'SIM-CHECK OK ' : 'SIM-CHECK FAIL ') + JSON.stringify({ version: VERSION, ms: Date.now() - t0, ...r }));
process.exit(r.ok ? 0 : 1);
