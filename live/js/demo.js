// demo.js — JazzTown CityLifer v3.00. Two autopilots.
//  seedShowcase(sim, year): fast-forwards a fresh 1910 town to `year` under a sensible mayor, so the title deck plays
//    in front of a living late-1920s city (clubs open, cranes up) instead of an empty grid.
//  DemoMayor: the five-minute playthrough the promo recorder films (and the smoke runs compressed with opts.scale):
//    the deck -> take office -> walk and talk -> zone from the map -> the Treasury -> a club after dark -> the decade
//    dash to 2020 (every Clarion folded after a beat, cameras cycling) -> the finale -> signing the Hall of Mayors.
import * as THREE from 'three';
import { SECONDS_PER_MONTH, lotGeom, blockCenter, LANDMARKS } from './sim.js';
import { EVENTS } from './eras.js';

/** a mayor's zoning pass: fill up to n empty lots nearest the centre with a lively mix (J near the park and levee) */
export function zonePass(sim, n, month = 0) {
    const ids = sim.lots.map((L, i) => i).filter((i) => !sim.lots[i].z && !sim.lots[i].lm);
    ids.sort((a, b) => { const A = lotGeom(a), B = lotGeom(b); return Math.hypot(A.x, A.z) - Math.hypot(B.x, B.z); });
    const out = [];
    for (const id of ids.slice(0, n)) {
        const g = lotGeom(id), r = sim.r01(id, month), park = blockCenter(LANDMARKS.park.bx, LANDMARKS.park.bz);
        const nearJazz = Math.hypot(g.x - park.x, g.z - park.z) < 26 || g.bz >= 5;
        const z = nearJazz && r < 0.25 ? 'J' : g.bz >= 6 && r < 0.45 ? 'I' : (g.bx === 3 || g.bx === 4) && r < 0.6 ? 'C' : r < 0.62 ? 'R' : r < 0.86 ? 'C' : r < 0.94 ? 'J' : 'I';
        const res = sim.zone(id, z); if (res.ok) out.push(id);
    }
    return out;
}
export function seedShowcase(sim, year) {
    sim.reset(1928);
    let m = 0;
    while (sim.year < year && m < 2000) {
        if (m % 24 === 3) zonePass(sim, 14, m);
        sim.update(SECONDS_PER_MONTH, 1); m++;
    }
    zonePass(sim, 10, m + 1);   // a few fresh sites so the deck has scaffolds and cranes
    for (let k = 0; k < 3; k++) sim.update(SECONDS_PER_MONTH * 0.3, 1);
    sim.month = Math.floor(sim.month) + 0.85;   // an evening
}

export class DemoMayor {
    constructor(game, opts = {}) {
        this.g = game; this.k = opts.scale || 1; this.t = 0; this.i = -1; this.stepName = 'start'; this.done = false; this.endBy = (opts.endBy || 282) * this.k;   // the finale lands here (demo seconds): the dash speed adapts to make it
        this.steps = this.build(opts);
    }
    build(opts) {
        const g = this.g, k = this.k, S = [];
        let at = 0; const add = (name, dur, run, tick) => { S.push({ name, at, run, tick }); at += dur * k; };
        const page = (id, dur) => add('page:' + id, dur, () => { g.autoPage = false; g.gotoPage(['title', 'story1', 'story2', 'tutorial1', 'tutorial2', 'tutorial3', 'tutorial4', 'tutorial5'].indexOf(id) >= 0 ? ['title', 'story1', 'story2', 'tutorial1', 'tutorial2', 'tutorial3', 'tutorial4', 'tutorial5'].indexOf(id) : 0); });
        if (!opts.skipDeck) { page('title', 7); page('story1', 5); page('story2', 4); page('tutorial4', 5); page('tutorial5', 9); }
        add('take office', 2.5, () => { g.takeOffice(false); });
        add('walk main street', 9, () => { g.demoView = null; g.setMode('walk'); g.autoWalk = new THREE.Vector3(2.7, 0, 2.8); },
            (gg) => { if (!gg.autoWalk && !this.turned) { this.turned = true; const p = blockCenter(LANDMARKS.park.bx, LANDMARKS.park.bz); gg.autoWalk = new THREE.Vector3(p.x - 6.4, 0, p.z - 6.4); } });
        const chat = () => { const p = g.life.nearestPed(g.player.x, g.player.z, 80); if (p) { g.player.x = p.mesh.position.x + 1.1; g.player.z = p.mesh.position.z + 0.5; g.camYaw = Math.atan2(g.player.x - p.mesh.position.x, g.player.z - p.mesh.position.z); } g.talk(); };
        add('talk', 4, chat);
        add('talk again', 4, chat);
        add('the map', 3, () => { g.setMode('map'); g.mapH = 64; g.mapTarget.set(0, 0, 0); g.mapPitch = Math.atan2(1, 0.62); });   // v3.01: v3.00's map framing
        add('zone', 10, () => { this.zq = zoneQueue(g.sim); g.tool = 'R'; g.ui.renderToolbar(); },
            (gg, dt) => { this.zt = (this.zt || 0) + dt; while (this.zq && this.zq.length && this.zt > 0.35 * k) { this.zt -= 0.35 * k; const [id, z] = this.zq.shift(); gg.tool = z; gg.ui.renderToolbar(); gg.hoverLot = id; gg.city.setHover(id); gg.applyTool(id); const lg = lotGeom(id); gg.mapTarget.lerp(new THREE.Vector3(lg.x, 0, lg.z), 0.25); } });
        add('treasury', 6, () => { g.ui.toggleBudget(true); },
            (gg, dt) => { const s = gg.sim; s.setTax(s.tax + (0.085 - s.tax) * Math.min(1, dt)); s.setService('culture', s.services.culture + (1.3 - s.services.culture) * Math.min(1, dt)); s.setService('police', s.services.police + (1.2 - s.services.police) * Math.min(1, dt)); if (Math.random() < 0.2) gg.ui.toggleBudget(true); });
        add('build up', 16, () => { g.ui.toggleBudget(false); g.setSpeed(9); g.mapH = 52; },
            (gg, dt) => { gg.mapYaw += dt * 0.12; gg.mapPitch += (0.6 - gg.mapPitch) * Math.min(1, dt * 0.18); });   // v3.01: the Total War tilt, down toward the rising skyline
        add('after dark', 14, () => { g.setMode('walk'); const c = g.city.nearestClub(0, 30) || g.city.nearestClub(0, 0); if (c) { const cl = c.club, fz = cl.face === 0 ? 1 : -1; g.player.set(cl.x + 1.5, 0.15, cl.z + fz * 4.5); g.camYaw = fz > 0 ? 0 : Math.PI; } g.setSpeed(4); g.sim.month = Math.floor(g.sim.month) + 0.88; g.vHour = 21; },
            (gg) => { const c = gg.city.nearestClub(gg.player.x, gg.player.z); if (c && c.d > 3) gg.autoWalk = new THREE.Vector3(c.club.x + 0.8, 0, c.club.z); });
        add('the decade dash', 1, () => { g.speedOverride = 1000; g.demoView = 'skyline'; g.paused = false; });
        S.push({ name: 'dash', at, tick: (gg, dt) => {
            this.dt = (this.dt || 0) + dt; this.zoneT = (this.zoneT || 0) + dt;
            if (gg.state === 'play' && !this.signAt) {   // months left / seconds left (minus the Clarion papers still to fold)
                const rem = (2021 - 1910) * 12 - gg.sim.month, papers = EVENTS.length - gg.sim.fired.length, left = this.endBy - this.t - papers * 3.2 * k - 0.5 * k;
                gg.speedOverride = Math.max(60, Math.min(40000, rem * SECONDS_PER_MONTH / Math.max(1.5 * k, left)));
            }
            if (this.zoneT > 6 * k) { this.zoneT = 0; zonePass(gg.sim, 8, Math.floor(gg.sim.month)); }
            const views = ['skyline', 'map', 'orbit', 'street', 'club', 'river'], v = views[Math.floor(this.dt / (11 * k)) % views.length];
            if (gg.demoView !== v) { gg.demoView = v; gg.demoStart = gg.t; gg.city.setOverlay(v === 'map'); }
            if (gg.state === 'finale' && !this.signAt) this.signAt = this.t + 3.5 * k;
            if (this.signAt && this.t > this.signAt && !this.signed) { this.signed = true; gg.demoDone = true; gg.speedOverride = 0; gg.demoView = null; gg.action('finale:sign', 'DPS'); this.done = true; this.stepName = 'signed'; }
        } });
        return S;
    }
    update(dt) {
        this.t += dt;
        while (this.i + 1 < this.steps.length && this.t >= this.steps[this.i + 1].at) { this.i++; const s = this.steps[this.i]; this.stepName = s.name; try { s.run?.(this.g, this); } catch (e) { (this.errors ||= []).push(String(e)); } }
        const cur = this.steps[this.i]; try { cur?.tick?.(this.g, dt, this); } catch (e) { (this.errors ||= []).push(String(e)); }
    }
}
function zoneQueue(sim) {
    const ids = sim.lots.map((L, i) => i).filter((i) => !sim.lots[i].z && !sim.lots[i].lm);
    ids.sort((a, b) => { const A = lotGeom(a), B = lotGeom(b); return Math.hypot(A.x - 9, A.z - 9) - Math.hypot(B.x - 9, B.z - 9); });
    return ids.slice(0, 18).map((id, n) => [id, n < 7 ? 'R' : n < 11 ? 'C' : n < 15 ? 'J' : 'R']);
}
