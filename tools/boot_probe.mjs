#!/usr/bin/env node
// tools/boot_probe.mjs — JazzTown CityLifer (Claude, 2026-12-02): does live/ boot in a real (muted, headless) browser?
// Captures page exceptions + console errors over CDP, reads window.JT, and saves screenshots of the title deck, the
// street on foot, the Mayor's map and the city after dark into _out/boot/. Prints BOOT-PROBE {json}.
//   node tools/boot_probe.mjs [--swiftshader] [--quick]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, '_out', 'boot');
const { startStaticServer, launchCdpSession, sweepOrphans } = await import(pathToFileURL('D:/DPS Playthrough Utility/lib/cdp.mjs').href);
const quick = process.argv.includes('--quick');
sweepOrphans('dps-jt-boot-');
fs.mkdirSync(OUT, { recursive: true });
const { server, baseUrl } = await startStaticServer(path.join(ROOT, 'live'));
let session = null; const out = { errors: [], shots: [] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
    session = await launchCdpSession(baseUrl + '/?probe=1', { width: 1280, height: 720, fps: 30, rafPump: false, tag: 'dps-jt-boot-', swiftshader: process.argv.includes('--swiftshader') });
    const { cdp } = session;
    await cdp.send?.('Runtime.enable').catch(() => {});
    cdp.on?.('Runtime.exceptionThrown', (e) => out.errors.push('EXC ' + (e?.exceptionDetails?.exception?.description || e?.exceptionDetails?.text || '').split('\n').slice(0, 2).join(' | ').slice(0, 300)));
    cdp.on?.('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') out.errors.push('CONSOLE ' + (e.args || []).map((a) => a.value || a.description || '').join(' ').slice(0, 300)); });
    const shot = async (name) => { try { const s = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); const p = path.join(OUT, name + '.jpg'); fs.writeFileSync(p, Buffer.from(s.data, 'base64')); out.shots.push(p); } catch (e) { out.errors.push('SHOT ' + String(e).slice(0, 120)); } };
    const st = () => cdp.ev('JSON.stringify(window.JT ? JT.getDebugState() : { noJT: true })').then((s) => JSON.parse(s)).catch((e) => ({ evalError: String(e).slice(0, 200) }));
    await wait(9000);
    out.boot = await st(); await shot('1_title');
    if (!out.boot.noJT && !out.boot.evalError) {
        out.selfCheck = await cdp.ev('JSON.stringify(JT.selfCheck())').then((s) => JSON.parse(s)).catch((e) => ({ evalError: String(e).slice(0, 200) }));
        if (!quick) {
            await cdp.ev('JT.page(7)'); await wait(5000); await shot('2_tutorial_decades');
            await cdp.ev('JT.page(6)'); await wait(3500); await shot('3_tutorial_club');
            await cdp.ev('JT.takeOffice(false)'); await wait(4500); out.play = await st(); await shot('4_street');
            await cdp.ev('jtGame.setMode("map")'); await wait(2500); await shot('5_map');
            await cdp.ev('jtGame.sim.month = Math.floor(jtGame.sim.month) + 0.9; jtGame.setMode("walk")'); await wait(2500); await shot('6_night_street');
            await cdp.ev('jtGame.camPitch = 0.55; jtGame.camDist = 9'); await wait(1500); await shot('7_night_wide');
            await cdp.ev('jtGame.sim.month = Math.floor(jtGame.sim.month) + 0.5; jtGame.camPitch = 0.3; jtGame.camDist = 5; jtGame.camYaw = Math.PI * 0.8'); await wait(2500); await shot('8_day_street');
            for (const d of [1950, 2000]) {
                await cdp.ev(`jtGame.city.previewDecade = ${d}; jtGame.city.rebuildAll(); jtGame.life.setEra(jtGame.city.viewEra()); jtGame.setMode('map'); jtGame.mapH = 34; jtGame.mapTarget.set(-9, 0, -9); jtGame.mapYaw = 0.7`);
                await wait(5000); await shot('9_day_' + d + 's');
            }
            await cdp.ev('jtGame.city.previewDecade = null; jtGame.city.rebuildAll(); jtGame.life.setEra(jtGame.sim.era); jtGame.setMode("walk")'); await wait(1500);
            out.after = await st();
        }
    }
} catch (e) { out.errors.push('HARNESS ' + String(e?.message || e).slice(0, 200)); }
finally { try { await session?.cleanup?.(); } catch (_) {} try { server?.close?.(); } catch (_) {} }
console.log('BOOT-PROBE ' + JSON.stringify(out));
