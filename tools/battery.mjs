#!/usr/bin/env node
// tools/battery.mjs — JazzTown CityLifer v3.00 (Claude, 2026-12-02): the game's battery, after Riders of the Nine Planes'
// tools/battery.sh by way of Archipelago Zero's battery_az.mjs, molded to a three.js city.
//   Lane 1 light (headless Node/Python, bounded parallel): ES-module link check, the HD model census (every model, every
//     decade, held to the FOTF detail floor), the city sim's century self-check, the Songbook audit, the offline check,
//     the line count (THE TALLY page).
//   Lane 2 heavy (serialized, real muted browser): the boot probe, the smoke (the whole century compressed), and the
//     promo recorder's DRY=1 gate.
// Blue `<name> exit=<rc> :: <summary> (X/Y)` lines to stdout + _out/battery-v<V>/SUMMARY; a red
// `[PRE-NOTE: TIME-INTENSIVE] ... (upcoming X/Y)` BEFORE Lane 2 and before each heavy check; `gentle.py release`
// midstride (GENTLE-* lines to GENTLE.log, never SUMMARY); last line `BATTERY DONE <N> ok / <M> not`; RECEIPT.json for
// the ship's preflight. Run it inside ONE gentle envelope:
//   python "D:/dps phaser projects/tools/gentle.py" run --preset test --release -- node tools/battery.mjs [names...]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENTLE = 'D:/dps phaser projects/tools/gentle.py';
const VER = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'live', 'js', 'sim.js'), 'utf8'))[1];
const OUT = path.join(ROOT, '_out', `battery-v${VER}`);
fs.mkdirSync(OUT, { recursive: true });
const SUM = path.join(OUT, 'SUMMARY'), GLOG = path.join(OUT, 'GENTLE.log');
fs.writeFileSync(SUM, ''); fs.writeFileSync(GLOG, '');
const blue = (l) => { fs.appendFileSync(SUM, l + '\n'); console.log(`\x1b[1;34m${l}\x1b[0m`); };
const red = (l) => { fs.appendFileSync(SUM, l + '\n'); console.log(`\x1b[1;31m${l}\x1b[0m`); };
const HOOK = ['--no-warnings', '--import', './tools/three_hook.mjs'];

const LIGHT = [
    { name: 'esm_check', cmd: 'node', args: ['--experimental-vm-modules', ...HOOK, 'tools/esm_check.mjs'], ok: 'ESM-CHECK OK' },
    { name: 'model_census', cmd: 'node', args: [...HOOK, 'tools/model_census.mjs'], ok: 'CENSUS OK' },
    { name: 'sim_check', cmd: 'node', args: ['tools/sim_check.mjs'], ok: 'SIM-CHECK OK' },
    { name: 'music_audit', cmd: 'python', args: ['-X', 'utf8', 'tools/music_audit.py'], ok: 'MUSIC-AUDIT OK' },
    { name: 'offline_check', cmd: 'node', args: ['tools/offline_check.mjs'], ok: 'OFFLINE OK' },
    { name: 'linecount', cmd: 'python', args: ['-X', 'utf8', 'tools/linecount.py'], ok: 'TALLY OK' },
];
const HEAVY = [
    { name: 'boot_probe', cmd: 'node', args: ['tools/boot_probe.mjs', '--quick'], ok: '"selfCheck":{"ok":true', slow: 'muted headless Chrome boots the showcase city, JT.selfCheck(), ~20 s' },
    { name: 'smoke_jt', cmd: 'node', args: ['tools/smoke_jt.mjs'], ok: 'SMOKE-JT OK', slow: 'the whole century 1910 -> 2020 compressed in a real browser: office, map, treasury, club, 16 Clarions, finale, Hall, save round trip, ~60 s' },
    { name: 'playthrough_dry', cmd: 'node', args: ['tools/record_take.mjs'], env: { DRY: '1' }, ok: 'DRY=1 GATE PASS', slow: 'the promo recorder on the deterministic rafPump path, ~1,000 frames, ~2.5 min' },
];
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const pick = (L) => (only.length ? L.filter((c) => only.includes(c.name)) : L);
const L1 = pick(LIGHT), L2 = pick(HEAVY), TOTAL = L1.length + L2.length;
let done = 0, ok = 0, not = 0;

function summarize(txt, okMark) {
    const lines = txt.split(/\r?\n/).filter((l) => l.trim() && !/ExperimentalWarning|trace-warnings|GENTLE-/.test(l));
    const hit = lines.find((l) => l.includes(okMark));
    let s = (hit || lines.slice(-2).join(' ')).replace(/\s+/g, ' ');
    if (s.startsWith('BOOT-PROBE')) { try { const o = JSON.parse(s.slice(11)); s = `BOOT OK selfCheck=${o.selfCheck?.ok} fps=${o.boot?.fps} tris=${o.boot?.city?.tris} draws=${o.boot?.renderer?.calls} errors=${o.errors.length}`; } catch (_) { /* keep raw */ } }
    if (s.startsWith('SMOKE-JT')) { try { const o = JSON.parse(s.replace(/^SMOKE-JT (OK|FAIL) /, '')); s = `${s.slice(0, 11)} ${JSON.stringify({ checks: o.checks, end: o.end, saveRound: o.saveRound, frameErrs: o.frameErrs, pools: o.pools })}`; } catch (_) { /* keep raw */ } }
    return s.slice(0, 300);
}
function finish(c, rc, txt) {
    fs.writeFileSync(path.join(OUT, c.name + '.log'), txt);
    if (rc === 0 && !txt.includes(c.ok)) rc = 1;   // fail closed: exit 0 without the success marker is a failure
    done++; if (rc === 0) ok++; else not++;
    blue(`${c.name} exit=${rc} :: ${summarize(txt, c.ok)} (${done}/${TOTAL})`);
}
function run(c) {
    return new Promise((resolve) => {
        let txt = '';
        const p = spawn(c.cmd, c.args, { cwd: ROOT, env: { ...process.env, PYTHONUTF8: '1', ...(c.env || {}) }, windowsHide: true });
        p.stdout.on('data', (d) => { txt += d; }); p.stderr.on('data', (d) => { txt += d; });
        const t = setTimeout(() => { try { spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)]); } catch (_) {} txt += '\nTIMEOUT 900 s'; }, 900000);
        p.on('close', (code) => { clearTimeout(t); resolve([code ?? 1, txt]); });
        p.on('error', (e) => { clearTimeout(t); resolve([1, txt + '\n' + e.message]); });
    });
}
function gentleRelease(why) {
    fs.appendFileSync(GLOG, `[${new Date().toTimeString().slice(0, 8)}] gentle release (${why})\n`);
    const r = spawnSync('python', ['-X', 'utf8', GENTLE, 'release'], { encoding: 'utf8' });
    const t = ((r.stdout || '') + (r.stderr || '')).trim(); if (t) { fs.appendFileSync(GLOG, t + '\n'); console.log(t); }
}

console.log(`BATTERY v${VER}: ${TOTAL} checks (${L1.length} light, ${L2.length} heavy) -> ${OUT}${path.sep}SUMMARY`);
// Lane 1: light, bounded parallel (one parent writer keeps (X/Y) monotonic)
const hr = spawnSync('python', ['-X', 'utf8', GENTLE, 'headroom', '--per-gb', '1.0', '--floor-gb', '3', '--most', '4'], { encoding: 'utf8' });
const workers = Math.max(1, Math.min(4, parseInt(((hr.stdout || '').trim().split(/\r?\n/).pop()) || '1', 10) || 1));
console.log(`lane1 workers=${workers} (gentle headroom)`);
{ const q = [...L1]; await Promise.all(Array.from({ length: workers }, async () => { while (q.length) { const c = q.shift(); const [rc, txt] = await run(c); finish(c, rc, txt); } })); }
// Lane 2: heavy, serialized
if (L2.length) {
    gentleRelease('pre-lane2');
    red(`[PRE-NOTE: TIME-INTENSIVE] lane2 starting next (serialized real-browser phase, ${L2.length} checks) ... (upcoming ${done + 1}/${TOTAL})`);
    for (const c of L2) {
        red(`[PRE-NOTE: TIME-INTENSIVE] ${c.name} starting next (${c.slow}) ... (upcoming ${done + 1}/${TOTAL})`);
        const [rc, txt] = await run(c); finish(c, rc, txt);
        if (c.name === 'smoke_jt') gentleRelease('post-smoke');
    }
}
fs.writeFileSync(path.join(OUT, 'RECEIPT.json'), JSON.stringify({ version: VER, total: TOTAL, ok, not, only, finished: new Date().toISOString() }, null, 1));
blue(`BATTERY DONE ${ok} ok / ${not} not`);
process.exit(not ? 1 : 0);
