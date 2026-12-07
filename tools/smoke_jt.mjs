#!/usr/bin/env node
// tools/smoke_jt.mjs — JazzTown CityLifer: the smoke (Lane 2, muted headless Chrome over CDP).
// Boots live/, runs JT.selfCheck(), then the DemoMayor's whole playthrough compressed (opts.scale): the deck, taking
// office, walking and talking, zoning from the map, the Treasury, a club after dark, the decade dash 1910 -> 2020 with
// every Clarion folded, the finale and signing the Hall of Mayors. Then a save/load round trip.
// Every `checks` array must be empty, saveRound true and frameErrs 0. Prints SMOKE-JT OK {json} | SMOKE-JT FAIL {json}.
//   node tools/smoke_jt.mjs [--scale 0.12]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, '_out', 'smoke');
const { startStaticServer, launchCdpSession, sweepOrphans } = await import(pathToFileURL('D:/DPS Playthrough Utility/lib/cdp.mjs').href);
const si = process.argv.indexOf('--scale'), SCALE = si > 0 ? +process.argv[si + 1] : 0.12;
sweepOrphans('dps-jt-smoke-'); fs.mkdirSync(OUT, { recursive: true });
const { server, baseUrl } = await startStaticServer(path.join(ROOT, 'live'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let session = null; const out = { checks: [], errors: [], samples: [] };
try {
    session = await launchCdpSession(baseUrl + '/?probe=1', { width: 1280, height: 720, fps: 30, rafPump: false, tag: 'dps-jt-smoke-' });
    const { cdp } = session;
    await cdp.send?.('Runtime.enable').catch(() => {});
    cdp.on?.('Runtime.exceptionThrown', (e) => out.errors.push('EXC ' + (e?.exceptionDetails?.exception?.description || e?.exceptionDetails?.text || '').split('\n').slice(0, 2).join(' | ').slice(0, 300)));
    cdp.on?.('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') out.errors.push('CONSOLE ' + (e.args || []).map((a) => a.value || a.description || '').join(' ').slice(0, 300)); });
    const J = (expr) => cdp.ev(`JSON.stringify(${expr})`).then((s) => JSON.parse(s));
    const st = () => J('JT.getDebugState()');
    await wait(8000);
    const boot = await st(); out.boot = { state: boot.state, page: boot.page, fps: boot.fps, tris: boot.city.tris, draws: boot.renderer.calls, tracks: boot.music.tracks };
    const sc = await J('JT.selfCheck()'); out.selfCheck = { ok: sc.ok, checks: sc.checks };
    if (!sc.ok) out.checks.push('selfCheck: ' + sc.checks.join('; '));
    if (boot.state !== 'splash' || boot.page !== 'title') out.checks.push(`boot landed on ${boot.state}/${boot.page}, not the title`);
    if (boot.music.tracks < 100) out.checks.push(`only ${boot.music.tracks} tracks`);
    // v3.01 the Songbook page follows the music: open it, jump to a track far below the fold, then press the real
    // shuffle button (it deals a new track): each time exactly one row is marked, it is the playing track, and it is
    // scrolled into the page's visible box.
    {
        const SB = {};
        const mark = () => J('(() => { const page = document.querySelector("#splash .page"), rows = [...document.querySelectorAll("#splash tr.sb-row.playing")], cur = jtGame.music.current, r = rows[0] && rows[0].getBoundingClientRect(), b = page && page.getBoundingClientRect(); return { page: JT.getDebugState().page, marked: rows.length, tid: rows[0] && rows[0].dataset.tid, cur: cur && cur.id, note: rows[0] && rows[0].querySelector(".sb-note").textContent, notes: [...document.querySelectorAll("#splash .sb-note")].filter((n) => n.textContent).length, inView: !!(r && b && r.top >= b.top - 1 && r.bottom <= b.bottom + 1), scrollTop: page && Math.round(page.scrollTop) }; })()');
        await cdp.ev('(() => { for (let i = 0; i < 40; i++) { JT.page(i); if (JT.getDebugState().page === "songbook") break; } })()'); await wait(400);
        SB.open = await mark();
        await cdp.ev('(() => { const m = jtGame.music; m.play(m.tracks[m.tracks.length - 5]); })()'); await wait(900);
        SB.deep = await mark();
        await cdp.ev('(() => { const b = document.getElementById("music-shuffle"); if (jtGame.music.shuffle) b.click(); b.click(); })()'); await wait(900);   // shuffle ON deals a new track
        SB.shuffled = await mark(); SB.shuffleOn = await J('jtGame.music.shuffle');
        await cdp.ev('(() => { if (jtGame.music.shuffle) document.getElementById("music-shuffle").click(); JT.page(0); })()'); await wait(300);
        for (const k of ['deep', 'shuffled']) { const x = SB[k];
            if (x.page !== 'songbook' || x.marked !== 1 || x.tid !== x.cur || x.notes !== 1 || !/♪/.test(x.note || '') || !x.inView) out.checks.push(`songbook: after ${k} the ♪ is not on the playing row in view ${JSON.stringify(x)}`); }
        if (SB.shuffled.cur === SB.deep.cur) out.checks.push('songbook: switching shuffle on did not deal a new track');
        if (!(SB.deep.scrollTop > 200)) out.checks.push(`songbook: the list did not scroll down to track ${SB.deep.cur} (scrollTop ${SB.deep.scrollTop})`);
        out.songbook = SB;
    }
    // the whole playthrough, compressed
    await cdp.ev(`JT.startDemo({ scale: ${SCALE} })`);
    const t0 = Date.now(); let last = null, minFps = 999, sawPlay = false, sawMap = false, sawNight = false, sawClubMusic = false, maxDecade = 0;
    while (Date.now() - t0 < 240000) {
        await wait(1000); const s = await st().catch(() => null); if (!s) continue; last = s;
        if (s.state === 'play') { sawPlay = true; minFps = Math.min(minFps, s.fps); }
        if (s.mode === 'map') sawMap = true; if (s.night > 0.6 && s.state === 'play') sawNight = true; if (s.music.pool === 'club') sawClubMusic = true;
        maxDecade = Math.max(maxDecade, s.decade || 0);
        if (out.samples.length < 400) out.samples.push([Math.round((Date.now() - t0) / 1000), s.state, s.mode, s.year, s.fps, s.music.pool, s.demo && s.demo.step]);
        if (s.demoDone) break;
    }
    const s = last || {};
    out.end = { state: s.state, page: s.page, year: s.year, ended: s.ended, papers: s.papers, keys: s.keys, mayors: s.mayors, talks: s.talks, zoned: s.zoned, built: s.built, starts: s.music?.starts, musicErrors: s.music?.errors, frameErrs: s.frameErrs, minFps, seconds: Math.round((Date.now() - t0) / 1000) };
    if (!s.demoDone) out.checks.push(`the demo never finished (last step ${JSON.stringify(s.demo)})`);
    if (!sawPlay) out.checks.push('never reached play'); if (!sawMap) out.checks.push("never opened the Mayor's map"); if (!sawNight) out.checks.push('never saw night in play');
    const mlog = await J('JT.musicLog()').catch(() => []); out.pools = [...new Set(mlog.map((m) => m.pool))];
    if (!sawClubMusic && !mlog.some((m) => m.pool === 'club')) out.checks.push('the club set never played');
    if (maxDecade < 2020) out.checks.push(`reached only the ${maxDecade}s`);
    if (!s.ended) out.checks.push('the century never ended');
    if ((s.papers || 0) < 15) out.checks.push(`only ${s.papers} Clarion papers shown (16 events)`);
    if ((s.talks || 0) < 2) out.checks.push(`talked to ${s.talks} citizens`);
    if ((s.mayors || 0) < 1) out.checks.push('the Hall of Mayors was not signed');
    if (s.page !== 'mayors') out.checks.push(`after signing the deck shows ${s.page}, not the Hall`);
    if ((s.music?.starts || 0) < 3) out.checks.push(`music started only ${s.music?.starts} times`);
    if (s.music?.errors) out.checks.push(`music errors ${s.music.errors}`);
    if ((s.demo?.errors || []).length) out.checks.push('demo errors: ' + s.demo.errors.join('; '));
    // save / load round trip (the sim's own hash)
    const rt = await J('(() => { const h = jtGame.sim.hashState(); JT.save(); jtGame.sim.money += 12345; const ok = JT.load(); return { ok, same: jtGame.sim.hashState() === h }; })()');
    out.saveRound = !!(rt.ok && rt.same); if (!out.saveRound) out.checks.push('save round trip failed ' + JSON.stringify(rt));
    // v3.01 the mouse, Total War style, by REAL input (CDP Input.dispatchMouseEvent -> pointer events): the wheel button
    // and ALT + drag turn and tilt the map without painting; the right button (and the left with no zone tool) grabs the
    // street and slides the map so the grabbed point stays under the cursor; the left button still paints; R/F tilt; the
    // wheel zooms; on foot a drag turns the camera; the Spotify button opens (here: would open) a Spotify search tab.
    {
        const M = {};
        const mouse = (type, x, y, button = 'none', buttons = 0, modifiers = 0, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, modifiers, clickCount: type === 'mouseMoved' || type === 'mouseWheel' ? 0 : 1, ...extra });
        const drag = async (button, mask, x0, y0, x1, y1, modifiers = 0, steps = 10) => {
            await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0, button, mask, modifiers);
            for (let i = 1; i <= steps; i++) { await mouse('mouseMoved', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, button, mask, modifiers); await wait(16); }
            await mouse('mouseReleased', x1, y1, button, 0, modifiers); await wait(250);
        };
        const cam = () => J('(() => { const g = jtGame; return { yaw: +g.mapYaw.toFixed(4), pitch: +g.mapPitch.toFixed(4), camYaw: +g.camYaw.toFixed(4), h: +g.mapH.toFixed(2), tx: +g.mapTarget.x.toFixed(3), tz: +g.mapTarget.z.toFixed(3), cy: +g.camera.position.y.toFixed(2), zoned: g.sim.lots.filter((l) => l.z).length, tool: g.tool, mode: g.mode }; })()');
        await cdp.ev('(() => { JT.stopDemo(); jtGame.demoView = null; jtGame.speedOverride = 0; JT.takeOffice(); })()'); await wait(2500);
        await cdp.ev('(() => { const g = jtGame; g.paused = true; g.setMode("map"); g.mapTarget.set(0, 0, 0); g.mapH = 60; g.mapYaw = 0.6; g.tool = "R"; g.ui.renderToolbar(); })()'); await wait(600);
        const c0 = await cam(); M.start = c0;
        await drag('middle', 4, 640, 360, 760, 300); const c1 = await cam(); M.middle = c1;
        if (!(Math.abs(c1.yaw - c0.yaw) > 0.3)) out.checks.push(`mouse: a wheel-button drag did not turn the map (yaw ${c0.yaw} -> ${c1.yaw})`);
        if (!(c0.pitch - c1.pitch > 0.1)) out.checks.push(`mouse: a wheel-button drag up did not tilt toward the skyline (pitch ${c0.pitch} -> ${c1.pitch})`);
        if (c1.zoned !== c0.zoned) out.checks.push('mouse: turning the view painted lots');
        await drag('left', 1, 640, 360, 540, 360, 1 /* Alt */); const c2 = await cam(); M.alt = c2;
        if (!(Math.abs(c2.yaw - c1.yaw) > 0.25)) out.checks.push(`mouse: ALT + drag did not turn the map (yaw ${c1.yaw} -> ${c2.yaw})`);
        if (c2.zoned !== c1.zoned) out.checks.push('mouse: ALT + drag painted lots');
        await cdp.ev('(() => { jtGame.mapPitch = Math.atan2(1, 0.62); })()'); await wait(300);
        const g0 = await J('(() => { const p = jtGame.groundAt(640, 420); return p && { x: p.x, z: p.z }; })()');
        await drag('right', 2, 640, 420, 520, 330); const c3 = await cam(); M.right = c3;
        const g1 = await J('(() => { const p = jtGame.groundAt(520, 330); return p && { x: p.x, z: p.z }; })()');
        const slid = Math.hypot(c3.tx - c2.tx, c3.tz - c2.tz), slip = g0 && g1 ? Math.hypot(g1.x - g0.x, g1.z - g0.z) : 99; M.slid = +slid.toFixed(2); M.slip = +slip.toFixed(2);
        if (!(slid > 3)) out.checks.push(`mouse: a right-button drag did not slide the map (moved ${slid.toFixed(2)})`);
        if (!(slip < 2.5)) out.checks.push(`mouse: the grabbed street did not stay under the cursor (slipped ${slip.toFixed(2)} units)`);
        if (c3.zoned !== c2.zoned) out.checks.push('mouse: sliding the map painted lots');
        await cdp.ev('(() => { jtGame.setTool(jtGame.tool); })()'); await wait(150);   // click the active tool again: no tool
        const c3b = await cam(); await drag('left', 1, 640, 360, 700, 420); const c4 = await cam(); M.leftNoTool = c4;
        if (c3b.tool !== null) out.checks.push(`mouse: re-clicking the tool did not clear it (${c3b.tool})`);
        if (!(Math.hypot(c4.tx - c3b.tx, c4.tz - c3b.tz) > 2)) out.checks.push('mouse: a left drag with no zone tool did not slide the map');
        if (c4.zoned !== c3b.zoned) out.checks.push('mouse: a left drag with no zone tool painted lots');
        // the left button still paints: click the screen point of any visible lot that is not JAZZ yet (the JAZZ tool)
        await cdp.ev('(() => { const g = jtGame; g.tool = "J"; g.ui.renderToolbar(); g.mapTarget.set(0, 0, 0); g.mapH = 80; g.mapPitch = 1.4; g.mapYaw = 0; })()'); await wait(500);
        const tgt = await J('(() => { const g = jtGame, V = g.mapTarget.constructor; for (let id = 0; id < g.sim.lots.length; id++) { const L = g.sim.lots[id]; if (L.lm || L.keep || L.z === "J" || L.c >= 0) continue; const q = g.lotGeom(id), v = new V(q.x, 0.15, q.z).project(g.camera); const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight; if (sx > 200 && sx < innerWidth - 300 && sy > 140 && sy < innerHeight - 140 && g.pickLot(sx, sy) === id && document.elementFromPoint(sx, sy) === g.renderer.domElement) return { id, sx, sy }; } return null; })()');
        if (!tgt) out.checks.push('mouse: no lot on the canvas to paint');
        else { const z0 = (await cam()).zoned; await mouse('mouseMoved', tgt.sx, tgt.sy); await mouse('mousePressed', tgt.sx, tgt.sy, 'left', 1); await mouse('mouseReleased', tgt.sx, tgt.sy, 'left', 0); await wait(250);
            const z1 = await J(`jtGame.sim.lots[${tgt.id}].z`); M.paint = { id: tgt.id, zone: z1 }; if (z1 !== 'J') out.checks.push(`mouse: a left click did not paint lot ${tgt.id} JAZZ (zone ${z1}, zoned ${z0})`); }
        // R / F tilt keys and the wheel
        const p0 = (await cam()).pitch; await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 }); await wait(500); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 });
        const p1 = (await cam()).pitch; M.keyR = [p0, p1]; if (!(p0 - p1 > 0.15)) out.checks.push(`mouse: R did not tilt the map up (${p0} -> ${p1})`);
        const h0 = (await cam()).h; await mouse('mouseWheel', 640, 360, 'none', 0, 0, { deltaX: 0, deltaY: 120 }); await wait(200); const h1 = (await cam()).h; M.wheel = [h0, h1];
        if (!(h1 > h0 * 1.05)) out.checks.push(`mouse: the wheel did not zoom out (${h0} -> ${h1})`);
        // the lowest tilt stays over the roofs
        await drag('middle', 4, 640, 600, 640, 100); const lo = await cam(); M.lowest = lo;
        const clear = await J('(() => { const g = jtGame, c = g.camera.position; return +(c.y - g.roofClear(c.x, c.z)).toFixed(2); })()'); M.roofMargin = clear;
        if (!(lo.pitch <= 0.23)) out.checks.push(`mouse: a long drag up did not reach the lowest tilt (${lo.pitch})`);
        if (!(clear >= -0.05)) out.checks.push(`mouse: the low camera sank into the roofs (margin ${clear})`);
        try { await cdp.ev('(() => { jtGame.paused = false; jtGame.vHour = 17.5; })()'); await wait(1200); const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(OUT, 'smoke_tilt_low.jpg'), Buffer.from(shot.data, 'base64')); await cdp.ev('(() => { jtGame.paused = true; })()'); } catch (_) {}
        // on foot: any drag turns the camera around the Mayor
        await cdp.ev('(() => { jtGame.setMode("walk"); })()'); await wait(400); const w0 = await cam(); await drag('left', 1, 640, 360, 800, 360); const w1 = await cam(); M.walk = [w0.camYaw, w1.camYaw];
        if (!(Math.abs(w1.camYaw - w0.camYaw) > 0.4)) out.checks.push(`mouse: a drag on foot did not turn the camera (${w0.camYaw} -> ${w1.camYaw})`);
        // the Spotify button opens a Spotify search for the playing track (window.open captured: no network in the smoke)
        const L = await J('(() => { window.__opened = null; window.open = (u) => { window.__opened = u; return {}; }; const m = jtGame.music; if (!m.current) m.current = m.tracks[0]; document.querySelector(\'#music-hud button[data-svc="spotify"]\').click(); return { opened: window.__opened, via: jtGame.ui.lastListen && jtGame.ui.lastListen.via, title: m.current.title }; })()');
        M.listen = L; if (!(L.opened && /^https:\/\/open\.spotify\.com\/search\/Doug%20Stoothoff%20/.test(L.opened) && L.via === 'tab')) out.checks.push('listen: the Spotify button did not open a Spotify search tab ' + JSON.stringify(L));
        out.mouse = M;
    }
    const fin = await st(); out.frameErrs = fin.frameErrs; if (fin.frameErrs) out.checks.push(`frameErrs ${fin.frameErrs}: ${fin.errors.join(' | ')}`);
    if (out.errors.length) out.checks.push(`${out.errors.length} page errors: ${out.errors[0]}`);
    try { const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(OUT, 'smoke_end.jpg'), Buffer.from(shot.data, 'base64')); } catch (_) {}
} catch (e) { out.checks.push('HARNESS ' + String(e?.message || e).slice(0, 200)); }
finally { try { await session?.cleanup?.(); } catch (_) {} try { server?.close?.(); } catch (_) {} }
fs.writeFileSync(path.join(OUT, 'smoke.json'), JSON.stringify(out, null, 1));
const brief = { ...out, samples: out.samples.length };
console.log((out.checks.length ? 'SMOKE-JT FAIL ' : 'SMOKE-JT OK ') + JSON.stringify(brief));
process.exit(out.checks.length ? 1 : 0);
