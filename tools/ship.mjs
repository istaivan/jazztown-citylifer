#!/usr/bin/env node
// tools/ship.mjs — JazzTown CityLifer (Claude, 2026-12-02): the ship, after Riders of the Nine Planes' tools/ship.sh.
// Nine steps, SHIP_TOTAL = 9:  preflight -> budget -> zips -> dist -> portable -> asar -> depot -> probe -> receipt
//   preflight  a green FULL battery receipt for this version (tools/battery.mjs) + the tally regenerated
//   budget     the itch build's size budget (live/ + docs under itch's 500 MB with headroom)
//   zips       itch / FULL / ARCHIVE_FULL (tools/package_jt_zips.py)
//   dist       electron-builder --win portable dir (Cat Blaster's Electron 43.8.4 toolchain, no second install)
//   portable   the portable EXE copied to the project root; size and timestamp prove it is THIS build
//   asar       app.asar holds live/index.html; the Songbook is unpacked beside it (streams from disk)
//   depot      jazztown-citylifer-v<U>-win-unpacked.zip (the Steam depot) at the project root
//   probe      the muted EXE probe on win-unpacked (JT_PROBE=1): boot, JT.selfCheck(), one Opus track end to end
//   receipt    SHIP_RECEIPT.json: every artifact, its size and sha256
// Blue `[HH:MM:SS] <step> exit=<rc> (X/9)` lines to stdout + _out/ship-v<V>/SHIP_STATUS.txt; a red
// `[PRE-NOTE: TIME-INTENSIVE] <step> starting next ... (upcoming X/9)` before zips, dist, depot and probe; last line
// `SHIP DONE ... (9/9)` or `SHIP STOPPED at <step>`. Every older artifact is kept.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VER = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'live', 'js', 'sim.js'), 'utf8'))[1], U = VER.replace(/\./g, '_');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const SLUG = 'jazztown-citylifer', OUT = path.join(ROOT, '_out', `ship-v${VER}`), STATUS = path.join(OUT, 'SHIP_STATUS.txt');
const CB = path.resolve(ROOT, '..', 'Rosebud Cat Blaster 2025-06-27');
const SHIP_TOTAL = 9; let SHIP_DONE = 0; const t0 = Date.now(), facts = {};
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(STATUS, '');
const hh = () => new Date().toTimeString().slice(0, 8);
const blue = (l) => { fs.appendFileSync(STATUS, l + '\n'); console.log(`\x1b[1;34m${l}\x1b[0m`); };
const red = (l) => { fs.appendFileSync(STATUS, l + '\n'); console.log(`\x1b[1;31m${l}\x1b[0m`); };
const step = (name, note = '') => { SHIP_DONE++; blue(`[${hh()}] ${name} exit=0${note ? ' :: ' + note : ''} (${SHIP_DONE}/${SHIP_TOTAL})`); };
const stop = (name, why) => { red(`[${hh()}] ${name} exit=1 :: ${why} (${SHIP_DONE + 1}/${SHIP_TOTAL})`); red(`SHIP STOPPED at ${name}`); process.exit(1); };
const pre = (name, why) => red(`[PRE-NOTE: TIME-INTENSIVE] ${name} starting next (${why}) ... (upcoming ${SHIP_DONE + 1}/${SHIP_TOTAL})`);
const sh = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { cwd: opts.cwd || ROOT, encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', ...(opts.env || {}) }, maxBuffer: 1 << 28, windowsHide: true, timeout: opts.timeout || 1800000 }); const txt = (r.stdout || '') + (r.stderr || ''); if (opts.log) fs.writeFileSync(path.join(OUT, opts.log + '.log'), txt); return { rc: r.status ?? 1, txt }; };
const mb = (p) => +(fs.statSync(p).size / 1048576).toFixed(1);
const sha = (p) => new Promise((res) => { const h = crypto.createHash('sha256'); fs.createReadStream(p).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))); });

console.log(`SHIP v${VER} (${PKG.version}): ${SHIP_TOTAL} steps -> ${STATUS}`);
// 1 preflight
{
    const rp = path.join(ROOT, '_out', `battery-v${VER}`, 'RECEIPT.json');
    const r = fs.existsSync(rp) ? JSON.parse(fs.readFileSync(rp, 'utf8')) : null;
    if (!r || r.version !== VER || r.not !== 0 || (r.only || []).length || !(r.total >= 9)) stop('preflight', `no green full battery receipt at ${rp}`);
    if (PKG.version !== `${VER.split('.')[0]}.${+VER.split('.')[1]}.0` && PKG.version !== VER + '.0' && PKG.version !== `${VER.split('.')[0]}.0.${+VER.split('.')[1]}`) stop('preflight', `package.json ${PKG.version} does not match ${VER}`);
    const lc = sh('python', ['-X', 'utf8', 'tools/linecount.py', '--version', VER], { log: 'linecount' }); if (lc.rc !== 0) stop('preflight', 'linecount failed');
    step('preflight', `battery ${r.ok} ok / 0 not; ${lc.txt.split('\n')[0].trim()}`);
}
// 2 budget
{
    let bytes = 0; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else bytes += fs.statSync(p).size; } };
    walk(path.join(ROOT, 'live')); const m = bytes / 1048576; facts.liveMB = +m.toFixed(1);
    if (m > 450) stop('budget', `live/ is ${m.toFixed(0)} MB, too close to itch's 500 MB`);
    step('budget', `live/ ${m.toFixed(1)} MB of itch's 500 MB`);
}
// 3 zips
pre('zips', 'itch + FULL + ARCHIVE_FULL, ~0.7 GB written');
{ const r = sh('python', ['-X', 'utf8', 'tools/package_jt_zips.py'], { log: 'zips' }); if (r.rc !== 0 || !r.txt.includes('ZIPS OK')) stop('zips', r.txt.trim().split('\n').pop()); step('zips', r.txt.trim().split('\n').pop().slice(0, 240)); }
// 4 dist
pre('dist', 'electron-builder portable + dir with the Songbook unpacked, ~2-4 min');
const DIST = path.join(ROOT, 'dist-desktop');
{
    const cli = path.join(CB, 'node_modules', 'electron-builder', 'cli.js');
    if (!fs.existsSync(cli)) stop('dist', 'no electron-builder at ' + cli);
    const r = sh('node', [cli, '--win', 'portable', 'dir', '--projectDir', ROOT, '-c.npmRebuild=false'], { log: 'dist', timeout: 1800000, env: { ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES: 'true' } });
    const exe = path.join(DIST, `JazzTownCityLifer-v${PKG.version}-win64.exe`), un = path.join(DIST, 'win-unpacked', 'JazzTownCityLifer.exe');
    if (r.rc !== 0 || !fs.existsSync(exe) || !fs.existsSync(un)) stop('dist', `electron-builder exit ${r.rc}: ${r.txt.trim().split('\n').slice(-3).join(' | ').slice(0, 300)}`);
    if (fs.statSync(exe).mtimeMs < t0) stop('dist', 'the portable EXE predates this ship (stale)');
    facts.exe = exe; facts.unpacked = un; step('dist', `${path.basename(exe)} ${mb(exe)} MB + win-unpacked`);
}
// 5 portable
{
    const dst = path.join(ROOT, path.basename(facts.exe)); fs.copyFileSync(facts.exe, dst);
    if (fs.statSync(dst).size !== fs.statSync(facts.exe).size) stop('portable', 'copy size mismatch');
    facts.rootExe = dst; step('portable', `${path.basename(dst)} at the project root, ${mb(dst)} MB, built ${new Date(fs.statSync(facts.exe).mtimeMs).toTimeString().slice(0, 8)}`);
}
// 6 asar
{
    const res = path.join(DIST, 'win-unpacked', 'resources'), asar = path.join(res, 'app.asar'), unp = path.join(res, 'app.asar.unpacked', 'live', 'assets', 'music');
    if (!fs.existsSync(asar)) stop('asar', 'no app.asar');
    const buf = fs.readFileSync(asar), hl = buf.readUInt32LE(12), header = buf.slice(16, 16 + hl).toString('utf8');
    if (!header.includes('"index.html"') || !header.includes('"main.js"')) stop('asar', 'app.asar lacks live/index.html or js/main.js');
    const opus = fs.existsSync(unp) ? fs.readdirSync(unp).filter((f) => f.endsWith('.opus')).length : 0;
    if (opus < 110) stop('asar', `only ${opus} Opus files unpacked`);
    step('asar', `app.asar ${mb(asar)} MB holds live/; ${opus} Opus unpacked beside it`);
}
// 7 depot
pre('depot', 'win-unpacked -> Steam depot zip, ~0.4 GB');
{
    const zip = path.join(ROOT, `${SLUG}-v${U}-win-unpacked.zip`);
    const py = `import zipfile,os,sys\nsrc=sys.argv[1];dst=sys.argv[2]\nwith zipfile.ZipFile(dst,'w') as z:\n  for d,ds,fs in os.walk(src):\n    for f in fs:\n      p=os.path.join(d,f);a=os.path.join('JazzTownCityLifer-win-unpacked',os.path.relpath(p,src))\n      z.write(p,a,compress_type=zipfile.ZIP_STORED if f.lower().endswith(('.opus','.mp3','.png','.jpg','.asar','.pak','.dat','.bin')) else zipfile.ZIP_DEFLATED)\nprint('DEPOT OK',os.path.getsize(dst))\n`;
    const pf = path.join(OUT, 'depot.py'); fs.writeFileSync(pf, py);
    const r = sh('python', ['-X', 'utf8', pf, path.join(DIST, 'win-unpacked'), zip], { log: 'depot' });
    if (r.rc !== 0 || !r.txt.includes('DEPOT OK')) stop('depot', r.txt.trim().slice(-200));
    facts.depot = zip; step('depot', `${path.basename(zip)} ${mb(zip)} MB`);
}
// 8 probe
pre('probe', 'the muted EXE probe on win-unpacked: boot, selfCheck, one Opus track end to end, ~30-60 s');
{
    const rep = path.join(OUT, 'probe_report.txt'); try { fs.unlinkSync(rep); } catch (_) {}
    const r = await new Promise((resolve) => {
        let txt = ''; const p = spawn(facts.unpacked, [], { env: { ...process.env, JT_PROBE: '1', JT_PROBE_REPORT: rep }, windowsHide: true });
        p.stdout.on('data', (d) => { txt += d; }); p.stderr.on('data', (d) => { txt += d; });
        const t = setTimeout(() => { spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)]); txt += '\nPROBE TIMEOUT'; }, 180000);
        p.on('close', (code) => { clearTimeout(t); resolve({ rc: code ?? 1, txt }); });
    });
    const line = (fs.existsSync(rep) ? fs.readFileSync(rep, 'utf8') : r.txt).split('\n').find((l) => l.startsWith('PROBE ')) || '';
    fs.writeFileSync(path.join(OUT, 'probe.log'), r.txt + '\n' + line);
    let o = null; try { o = JSON.parse(line.slice(6)); } catch (_) { /* reported below */ }
    if (!o || o.verdict !== 'OK') stop('probe', `EXE probe ${o ? JSON.stringify({ verdict: o.verdict, selfCheck: o.selfCheck, frameErrs: o.frameErrs, musicOpus: o.musicOpus, online: o.online, listen: o.listen, error: o.error }) : 'no PROBE line: ' + r.txt.slice(-200)}`);
    facts.probe = o; step('probe', `v${o.version} ${o.origin} selfCheck=${o.selfCheck} tris=${o.tris} tracks=${o.tracks} opus ${o.musicOpus.src} played ${o.musicOpus.t}s (${typeof o.musicOpus.dur === 'number' ? o.musicOpus.dur + ' s long' : o.musicOpus.dur || 'streaming'}), listen button -> ${o.listen && o.listen.host ? o.listen.host.url.slice(0, 48) + '...' : 'none'}, offline (${o.online} net requests)`);
}
// 9 receipt
{
    const arts = [`${SLUG}-v${U}-itch.zip`, `${SLUG}-v${U}_FULL.zip`, `${SLUG}-v${U}_ARCHIVE_FULL.zip`, `${SLUG}-v${U}-win-unpacked.zip`, path.basename(facts.rootExe)].map((f) => path.join(ROOT, f));
    const list = []; for (const a of arts) { if (!fs.existsSync(a)) stop('receipt', 'missing ' + a); list.push({ file: path.basename(a), mb: mb(a), sha256: await sha(a) }); }
    fs.writeFileSync(path.join(OUT, 'SHIP_RECEIPT.json'), JSON.stringify({ version: VER, package: PKG.version, shipped: new Date().toISOString(), minutes: +((Date.now() - t0) / 60000).toFixed(1), artifacts: list, probe: facts.probe, liveMB: facts.liveMB }, null, 1));
    step('receipt', list.map((a) => `${a.file} ${a.mb} MB`).join(' · '));
}
blue(`SHIP DONE v${VER}: 5 artifacts in ${((Date.now() - t0) / 60000).toFixed(1)} min (${SHIP_TOTAL}/${SHIP_TOTAL})`);
