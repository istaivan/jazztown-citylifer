#!/usr/bin/env node
// tools/record_take.mjs — JAZZTOWN CITYLIFER 5-minute (300.0 s) playthrough + store-art suite (v3.00, Claude, 2026-12-02).
// Built on D:\DPS Playthrough Utility (lib/cdp, video, diversity, storeart), after Frozen Tetris's, Archipelago Zero's
// and FOTF's recorders. The player is the game's own DemoMayor (live/js/demo.js): the deck, taking office, the street,
// the Mayor's map, the Treasury, a club after dark, the decade dash 1910 -> 2020 with every Clarion, the finale and the
// Hall of Mayors. Frames are pumped deterministically at 30 fps; the soundtrack is seven Songbook cues by Douglas P.
// Stoothoff mixed offline (the in-game music bar is locked to the same cues); the page itself is muted (?probe=1).
//   DRY=1 node tools/record_take.mjs   -> fast gate (the demo at scale 0.1, no capture), prints DRY=1 GATE PASS|FAIL
//   node tools/record_take.mjs         -> promo/v<V>/ (16:9 + 4:3 MP4 + 45 store images) + PLAYTHROUGH_HISTORY.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = path.join(ROOT, 'live');
const UTIL = 'D:/DPS Playthrough Utility';
const { startStaticServer, launchCdpSession, openVideoPipe, mixTracksAndMux, sweepOrphans, createCaptureWatchdog } = await import(pathToFileURL(path.join(UTIL, 'lib/cdp.mjs')).href);
const { videoFilespec, nextKeepForeverTake, auditVideo, formatChapterTime } = await import(pathToFileURL(path.join(UTIL, 'lib/video.mjs')).href);
const { freshSeed, parseSeed, formatSeed, deriveRunSeed, readHistory, appendHistory } = await import(pathToFileURL(path.join(UTIL, 'lib/diversity.mjs')).href);
const { buildStoreArtSuite, auditPromoPack } = await import(pathToFileURL(path.join(UTIL, 'lib/storeart.mjs')).href);

const DRY = process.env.DRY === '1';
const FPS = 30, TOTAL_SECS = 300, K = DRY ? 0.1 : 1;
const SLUG = 'JazzTownCityLifer', GAME_TITLE = 'JazzTown CityLifer';
const VERSION = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(LIVE, 'js', 'sim.js'), 'utf8'))[1];
const PROMO_DIR = path.join(ROOT, 'promo', `v${VERSION}`);
const OUT_DIR = path.join(ROOT, '_out', `storeart-v${VERSION.replace(/\./g, '_')}-${Date.now()}`);
fs.mkdirSync(PROMO_DIR, { recursive: true }); fs.mkdirSync(OUT_DIR, { recursive: true });
const TAKE_SEED = parseSeed(process.env.TAKE_SEED) || freshSeed();
const RUN_SEED = parseSeed(process.env.RUN_SEED) || deriveRunSeed(TAKE_SEED);
const history = readHistory(ROOT, GAME_TITLE);
const TAKE_N = DRY ? 1 : nextKeepForeverTake(PROMO_DIR, SLUG, VERSION);

// the Songbook, as shipped; cues picked by the take seed so takes differ (and avoid the last take's tracks)
const tsrc = fs.readFileSync(path.join(LIVE, 'js', 'tracks.js'), 'utf8'), TRACKS = JSON.parse(tsrc.slice(tsrc.indexOf('['), tsrc.lastIndexOf(']') + 1));
const lastTracks = new Set((history[history.length - 1]?.tracks) || []);
let rs = TAKE_SEED >>> 0; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const used = new Set();
const pickPool = (pool, prefer) => { const fav = prefer && TRACKS.find((t) => prefer.test(t.title) && !used.has(t.id)); if (fav) { used.add(fav.id); return fav; } const L = TRACKS.filter((t) => t.pool === pool && !used.has(t.id) && !lastTracks.has(path.basename(t.file))); const t = L[Math.floor(rnd() * L.length)] || TRACKS.find((x) => x.pool === pool); used.add(t.id); return t; };
const ORIGINAL = TRACKS.find((t) => t.original) || TRACKS[0];
// the cue sheet follows the DemoMayor's timeline (seconds at scale 1; see live/js/demo.js build())
const CUES = [
    { at: 0, pool: 'title', track: ORIGINAL, label: 'Title deck — the original 2025 night bed' },
    { at: 30, pool: 'day', track: pickPool('day'), label: 'Taking office — the day bed' },
    { at: 84.5, pool: 'club', track: pickPool('club', /Venetian Blind|Brass Button|Coolin/), label: 'After hours — the club set' },
    { at: 99.5, pool: 'night', track: pickPool('night'), label: 'The decade dash — night' },
    { at: 162, pool: 'day', track: pickPool('day'), label: 'The decade dash — day' },
    { at: 224, pool: 'night', track: pickPool('night'), label: 'The decade dash — night' },
    { at: 285.5, pool: 'club', track: pickPool('club', /Big Club/), label: 'The Hall of Mayors' },
];
const STEP_LABELS = { 'page:title': `Title — JAZZTOWN CITYLIFER v${VERSION}`, 'page:story1': 'The River Town, 1910', 'page:story2': 'A Century in Swing', 'page:tutorial4': 'Tutorial — After Hours (live demo)', 'page:tutorial5': 'Tutorial — The Turning Decades (live demo)',
    'take office': 'Taking office', 'walk main street': 'On foot down Main Street', talk: 'Talking with the citizens', 'the map': "The Mayor's map", zone: 'Zoning: R, C and the first jazz clubs', treasury: 'The Treasury: tax and culture',
    'build up': 'Scaffolds, cranes and new storeys', 'after dark': 'After dark at the club', 'the decade dash': 'The decade dash, 1910 -> 2020', dash: 'The Clarion through the century', signed: 'The Hall of Mayors' };

sweepOrphans('dps-jt-take-');
const { server, baseUrl } = await startStaticServer(LIVE);
let session = null, vpipe = null;
const videoOnlyMp4 = path.join(OUT_DIR, 'video_only.mp4');
const chapters = [], stats = { framesCaptured: 0, steps: [], maxYear: 0, papers: 0, keys: 0, talks: 0, zoned: 0, built: 0, mayors: 0, ended: false, demoDone: false, minFps: 999, decades: new Set() };
const realErrors = [];
try {
    session = await launchCdpSession(baseUrl + '/?probe=1', { width: 1280, height: 720, fps: FPS, rafPump: true, syncDateNow: true, stubHeadlessAudioDecode: true, tag: 'dps-jt-take-' });
    const { cdp } = session;
    for (let i = 0; i < 200; i++) { await cdp.ev('window.__pump && window.__pump(2)').catch(() => {}); if (await cdp.ev('Boolean(window.JT && window.jtGame && jtGame.city.pending === 0)').catch(() => false)) break; await new Promise((r) => setTimeout(r, 100)); }
    await cdp.ev(`window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message || e.error)));
        jtGame.music.locked = true;
        window.__cue = (t, pool) => { const m = jtGame.music; m.pool = pool; m.play(t); };
        JT.startDemo({ scale: ${K} });`);
    if (!DRY) vpipe = openVideoPipe(videoOnlyMp4, { width: 1280, height: 720, fps: FPS });
    const total = Math.round(TOTAL_SECS * K * FPS) + (DRY ? 90 : 0);
    const watchdog = createCaptureWatchdog({ maxFrameMs: 30_000, totalFrames: total, mileposts: 20, statusFile: path.join(OUT_DIR, 'VIDEO_STATUS.txt') });
    let cueIdx = -1, lastStep = null;
    for (let f = 0; f < total; f++) {
        const sec = f / FPS / K;
        while (cueIdx + 1 < CUES.length && sec >= CUES[cueIdx + 1].at) { cueIdx++; const c = CUES[cueIdx]; await cdp.ev(`window.__cue(${JSON.stringify(c.track)}, ${JSON.stringify(c.pool)})`); }
        if (f % 15 === 0) {
            const d = await cdp.ev('JSON.stringify(JT.getDebugState())').then(JSON.parse).catch(() => null);
            if (d) {
                const step = d.demoDone ? 'signed' : d.demo && d.demo.step;
                if (step && step !== lastStep) { lastStep = step; stats.steps.push(step); const lab = STEP_LABELS[step] || (step.startsWith('page:') ? 'The deck' : null); if (lab && (!chapters.length || chapters[chapters.length - 1].label !== lab)) chapters.push({ time: formatChapterTime(sec), label: lab }); }
                stats.maxYear = Math.max(stats.maxYear, d.year); stats.papers = Math.max(stats.papers, d.papers); stats.keys = Math.max(stats.keys, d.keys); stats.talks = Math.max(stats.talks, d.talks || 0); stats.zoned = Math.max(stats.zoned, d.zoned); stats.built = Math.max(stats.built, d.built);
                stats.mayors = Math.max(stats.mayors, d.mayors); stats.ended = stats.ended || d.ended; stats.demoDone = stats.demoDone || d.demoDone; if (d.state === 'play') stats.decades.add(d.decade);
            }
        }
        await cdp.ev('window.__pump(1)');
        if (!DRY && vpipe) { await vpipe.writeFrame(await cdp.captureJpeg(84)); watchdog.tick(lastStep || 'boot', f, total); }
        stats.framesCaptured++;
    }
    const errs = await cdp.ev('window.__errs || []').catch(() => []);
    const fe = await cdp.ev('JT.getDebugState().frameErrs').catch(() => 0);
    realErrors.push(...errs.filter((e) => !/AudioContext|play\(\) request|NotAllowedError|decodeAudioData/.test(e)));
    if (fe) realErrors.push(`frameErrs ${fe}`);
    const gatePass = realErrors.length === 0 && stats.demoDone && stats.ended && stats.papers >= 15 && stats.mayors >= 1 && stats.talks >= 2 && stats.decades.size >= 11;
    const summary = `year=${stats.maxYear} decades=${stats.decades.size} papers=${stats.papers} keys=${stats.keys} talks=${stats.talks} zoned=${stats.zoned} built=${stats.built} hall=${stats.mayors} demoDone=${stats.demoDone} frames=${stats.framesCaptured} steps=${stats.steps.length}`;
    if (DRY) {
        console.log(`\nDRY=1 GATE ${gatePass ? 'PASS' : 'FAIL'}: ${summary}`);
        if (realErrors.length) console.log('Real errors:', realErrors);
        process.exitCode = gatePass ? 0 : 1;
    } else {
        if (vpipe) await vpipe.finish();
        const cues = CUES.map((c, i) => ({ file: path.join(LIVE, c.track.file), startSec: c.at, durationSec: (CUES[i + 1]?.at ?? TOTAL_SECS) - c.at }));
        watchdog.emitPreNote('ffmpeg 16:9 + 4:3 mux & store art suite', `${cues.length} Songbook cues by Douglas P. Stoothoff + 45 imgs`);
        const out16x9 = path.join(PROMO_DIR, videoFilespec(SLUG, VERSION, '16x9', TAKE_N));
        const out4x3 = path.join(PROMO_DIR, videoFilespec(SLUG, VERSION, '4x3', TAKE_N));
        mixTracksAndMux({ videoOnlyMp4, cues, totalSecs: TOTAL_SECS, out16x9, out4x3, outAudioWav: path.join(OUT_DIR, 'soundtrack_mix.wav') });
        watchdog.emitPromoStep(1, 4, '16:9 + 4:3 MP4 muxed');
        const a16 = auditVideo(out16x9, { maxBytes: 50_000_000, minSecs: 295 });
        const a43 = auditVideo(out4x3, { maxBytes: 50_000_000, minSecs: 295 });
        const packBuild = buildStoreArtSuite(ROOT, { fromVideo: out16x9, slug: SLUG, version: VERSION, outDir: PROMO_DIR, seed: TAKE_SEED, titleAtSec: 6, smooth: true });
        watchdog.emitPromoStep(2, 4, `store art suite generated (${packBuild.writtenCount || 45} imgs + contact_sheet.jpg)`);
        const packAudit = auditPromoPack(PROMO_DIR);
        watchdog.emitPromoStep(3, 4, `ffprobe + PACK audit (${packAudit.ok ? 'PACK PASS' : 'PACK FAIL'}, 16:9=${a16.probe?.mb}MB, 4:3=${a43.probe?.mb}MB)`);
        fs.writeFileSync(path.join(PROMO_DIR, `${SLUG}_v${VERSION}_take${TAKE_N}_chapters.txt`), chapters.map((c) => `${c.time} ${c.label}`).join('\n') + '\n', 'utf8');
        fs.writeFileSync(path.join(PROMO_DIR, `${SLUG}_v${VERSION}_take${TAKE_N}_soundtrack.txt`), CUES.map((c, i) => `${formatChapterTime(c.at)} ${c.track.title} — ${c.track.album || ''} (Douglas P. Stoothoff) · ${c.label}`).join('\n') + '\n', 'utf8');
        console.log('\n=== JAZZTOWN CITYLIFER TAKE SUMMARY ===');
        console.log(`16:9 : ${out16x9} (${a16.probe?.mb} MB, ${a16.probe?.duration}s, audit=${a16.ok ? 'PASS' : 'FAIL'})`);
        console.log(` 4:3 : ${out4x3} (${a43.probe?.mb} MB, ${a43.probe?.duration}s, audit=${a43.ok ? 'PASS' : 'FAIL'})`);
        console.log(`Pack : ${packAudit.ok ? 'PACK PASS' : 'PACK FAIL'} (${packAudit.totalImages} images, contact=${packBuild.contactSheet})`);
        console.log(`Stats: ${summary}`);
        if (!a16.ok || !a43.ok || !packAudit.ok || !gatePass) { console.error('AUDIT FAILURES:', { a16: a16.checks, a43: a43.checks, pack: packAudit.checks, realErrors, gatePass }); process.exitCode = 1; }
        else {
            appendHistory(ROOT, GAME_TITLE, { version: VERSION, takeN: TAKE_N, durationSec: a16.probe?.duration ?? TOTAL_SECS, mb16: a16.probe?.mb, mb43: a43.probe?.mb, storeArtCount: packAudit.totalImages, packStatus: 'PACK PASS',
                takeSeed: formatSeed(TAKE_SEED), runSeed: formatSeed(RUN_SEED), tracks: CUES.map((c) => path.basename(c.track.file)), branches: stats.steps,
                mp4_16x9: path.basename(out16x9), mp4_4x3: path.basename(out4x3), contactSheet: packBuild.contactSheet, notes: `v${VERSION} uplift take; player = DemoMayor; ${summary}` });
            watchdog.emitPromoStep(4, 4, `Chapters + soundtrack + history updated (take ${TAKE_N}; ${history.length || 0} earlier)`);
            watchdog.emitDone(`OK (${a16.probe?.mb}MB 16:9 · ${a43.probe?.mb}MB 4:3 · ${packAudit.totalImages} imgs)`);
        }
    }
} finally {
    if (session) await session.cleanup().catch(() => {});
    server.close();
}
