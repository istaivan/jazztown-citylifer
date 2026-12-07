// tools/esm_check.mjs — JazzTown CityLifer. Parses every live/js module as an ES module and LINKS the whole import graph
// (vm.SourceTextModule), so a bad token or a missing named export fails here instead of blanking the game in the
// browser. `node --check` misses both. Prints ESM-CHECK OK <n> modules | ESM-CHECK FAIL.
// Run: node --experimental-vm-modules --import ./tools/three_hook.mjs tools/esm_check.mjs
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'live', 'js');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js'));
const mods = new Map(), fails = [];
const ctx = vm.createContext({});
for (const f of files) {
    try { mods.set(f, new vm.SourceTextModule(fs.readFileSync(path.join(DIR, f), 'utf8'), { identifier: f, context: ctx })); }
    catch (e) { fails.push(`${f}: ${e.message}`); }
}
const THREE = await import('three');
const threeMod = new vm.SyntheticModule(Object.keys(THREE), function () { for (const k of Object.keys(THREE)) this.setExport(k, THREE[k]); }, { identifier: 'three', context: ctx });
async function linker(spec, ref) {
    if (spec === 'three') return threeMod;
    const f = path.basename(spec); const m = mods.get(f);
    if (!m) throw new Error(`${ref.identifier} imports ${spec}, which is not a live/js module`);
    return m;
}
if (!fails.length) for (const [f, m] of mods) { try { if (m.status === 'unlinked') await m.link(linker); } catch (e) { fails.push(`${f}: ${e.message}`); } }
// index.html must point at a module that exists, and its importmap at the vendored three
const html = fs.readFileSync(path.join(ROOT, 'live', 'index.html'), 'utf8');
const entry = (html.match(/<script type="module" src="([^"]+)"/) || [])[1];
if (!entry || !fs.existsSync(path.join(ROOT, 'live', entry))) fails.push('index.html: module entry missing ' + entry);
const map = (html.match(/"three":\s*"([^"]+)"/) || [])[1];
if (!map || !fs.existsSync(path.join(ROOT, 'live', map))) fails.push('index.html: importmap three missing ' + map);
if (fails.length) { console.log('ESM-CHECK FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`ESM-CHECK OK ${mods.size} modules linked (entry ${entry}, three -> ${map})`);
