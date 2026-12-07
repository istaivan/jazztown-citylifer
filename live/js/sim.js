// sim.js — JazzTown CityLifer v3.00 (Claude, 2026-12-02). The city as numbers: pure logic, no three.js, so Node can
// run a whole century of it in the battery (selfCheck). This is the "Passive Metro" 2.10 planned and never kept —
// four zones (R/C/I/J), a treasury with a tax rate and five services, happiness, crime and JAZZ CULTURE, land value,
// construction and redevelopment through the decades, the events of a century, and the Mayor Rating.
//
// Time: one city MONTH is one day/night cycle; at 1x that is two real minutes (v2.00 ran one real second as one game
// minute, so a decade could never actually be lived — a big part of why it was "barely a game").
import { ERAS, EVENTS, eraFor } from './eras.js';

export const VERSION = '3.01';
export const GRID = { bx: 8, bz: 8, lx: 3, lz: 2, BLOCK: 12, STREET: 6, PITCH: 18, SIDEWALK: 1.0 };
export const SPEEDS = [0, 0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 64, 256, 512];
export const SECONDS_PER_MONTH = 120;
export const SERVICES = { police: { name: 'Police', cost: 0.05, w: 10 }, fire: { name: 'Fire', cost: 0.035, w: 8 }, health: { name: 'Health', cost: 0.04, w: 12 }, transit: { name: 'Transit', cost: 0.03, w: 8 }, culture: { name: 'Culture', cost: 0.025, w: 10 } };
export const LANDMARKS = { hall: { bx: 3, bz: 3, name: 'City Hall' }, park: { bx: 4, bz: 4, name: 'Bandstand Park' }, station: { bx: 4, bz: 0, name: 'Union Station' } };
export const ZONE_COST = 6000;
const JOBS_PER_FLOOR = { C: 900, I: 2200, J: 300 };
const START_YEAR = 1910, END_YEAR = 2020;

export function rngFrom(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function blockCenter(bx, bz) { return { x: (bx - (GRID.bx - 1) / 2) * GRID.PITCH, z: (bz - (GRID.bz - 1) / 2) * GRID.PITCH }; }
export function landmarkAt(bx, bz) { for (const [k, L] of Object.entries(LANDMARKS)) if (L.bx === bx && L.bz === bz) return k; return null; }
/** Lot geometry (shared with city.js): centre, footprint, facing, which sides are exposed. */
export function lotGeom(id) {
    const b = Math.floor(id / 6), k = id % 6, bx = b % GRID.bx, bz = Math.floor(b / GRID.bx), ix = k % 3, iz = Math.floor(k / 3);
    const c = blockCenter(bx, bz), lw = GRID.BLOCK / 3, ld = GRID.BLOCK / 2;
    const x = c.x - GRID.BLOCK / 2 + (ix + 0.5) * lw, z = c.z - GRID.BLOCK / 2 + (iz + 0.5) * ld + (iz ? 0.25 : -0.25);
    const face = iz ? 0 : 2, exposedX = ix === 0 ? -1 : ix === 2 ? 1 : 0;
    // sides in the building's local frame [front, right, back, left]; local +x is world +x when facing +z, world -x when facing -z
    const sides = [1, 0, 1, 0];
    if (exposedX) { const right = face === 0 ? exposedX > 0 : exposedX < 0; sides[right ? 1 : 3] = 1; }
    return { id, bx, bz, ix, iz, x, z, w: lw - 0.15, d: ld - 0.6, face, sides };
}

export class CitySim {
    constructor(seed = 1910) { this.listeners = {}; this.reset(seed); }
    on(ev, fn) { (this.listeners[ev] ||= []).push(fn); return this; }
    emit(ev, ...a) { for (const fn of this.listeners[ev] || []) { try { fn(...a); } catch (e) { (this.errors ||= []).push(String(e && e.stack || e)); } } }

    reset(seed = 1910) {
        this.seed = seed >>> 0; this.month = 0; this.money = 1_000_000; this.tax = 0.09;
        this.services = { police: 1, fire: 1, health: 1, transit: 1, culture: 1 };
        this.happiness = 62; this.jazz = 22; this.crime = 28; this.fx = { demandR: 0, demandC: 0, demandI: 0, demandJ: 0, happy: 0, heightMul: 0, serviceCost: 0, landValue: 0, jazzBoost: 0 };
        this.fired = []; this.news = []; this.history = []; this.ledger = { income: 0, expenses: 0, net: 0 }; this.demand = { R: 0.3, C: 0.2, I: 0.1, J: 0.2 };
        this.stats = { talks: 0, clubsVisited: [], zoned: 0, built: 0, protectedCount: 0, peakPop: 0 };
        this.lots = []; this.ended = false; this.lastMonthInt = 0; this.eraDecade = START_YEAR; this.month = 8 / 24;   // the first morning
        const R = rngFrom(this.seed ^ 0x9e3779b9);
        for (let id = 0; id < GRID.bx * GRID.bz * 6; id++) {
            const g = lotGeom(id), lm = landmarkAt(g.bx, g.bz);
            this.lots.push({ z: null, f: 0, t: 0, p: 0, c: -1, e: START_YEAR, s: (R() * 4294967296) >>> 0, lm: lm || null, keep: false, lv: 0.6, decay: false });
        }
        // 1910: the river town — a core around the civic blocks, industry on the levee, the first clubs where the music came up the river
        for (let id = 0; id < this.lots.length; id++) {
            const L = this.lots[id]; if (L.lm) continue;
            const g = lotGeom(id), dc = Math.hypot(g.bx - 3.5, g.bz - 3.5);
            if (dc > 2.7) continue;
            const avenue = g.bx === 3 || g.bx === 4, levee = g.bz >= 5, r = R();
            L.z = levee ? (r < 0.4 ? 'I' : r < 0.85 ? 'R' : 'C') : avenue ? (r < 0.6 ? 'C' : 'R') : (r < 0.7 ? 'R' : r < 0.95 ? 'C' : 'I');
            const ring = dc > 2.2 && R() < 0.55;   // the edge is zoned but still empty: the city is about to grow
            L.f = ring ? 0 : L.z === 'R' ? 3 + Math.floor(R() * 3) : L.z === 'C' ? 2 + Math.floor(R() * 3) : 2 + Math.floor(R() * 2);
        }
        for (const id of [this.lotIndex(2, 5, 1, 0), this.lotIndex(3, 5, 0, 0), this.lotIndex(2, 5, 2, 0)]) { const L = this.lots[id]; L.z = 'J'; L.f = 2 + (id % 2); }
        const rFloors = this.lots.reduce((a, L) => a + (L.z === 'R' ? L.f : 0), 0);
        this.perFloorR = Math.round(500000 / Math.max(1, rFloors) / 0.9);   // 500,000 souls in 1910, as the original game began
        this.initialClubs = this.count('J');
        this.recomputeLandValue(); this.recompute(); this.happiness = 62;
        this.emit('reset');
    }
    lotIndex(bx, bz, ix, iz) { return ((bz * GRID.bx + bx) * 6) + iz * 3 + ix; }
    count(z) { let n = 0; for (const L of this.lots) if (L.z === z && L.f > 0) n++; return n; }
    floors(z) { let n = 0; for (const L of this.lots) if (L.z === z) n += L.f; return n; }

    get year() { return START_YEAR + Math.floor(this.month / 12); }
    get monthOfYear() { return Math.floor(this.month) % 12; }
    get era() { return eraFor(this.year); }
    get prohibition() { return this.year >= 1920 && this.year < 1933; }
    get eraMoney() { return 1 + (this.year - START_YEAR) * 0.035; }
    dateString() {
        const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        return `${M[this.monthOfYear]} ${this.year}`;
    }
    /** hour of the city day (one month = one day/night cycle) */
    get hour() { return (this.month % 1) * 24; }

    /** Advance by real seconds at a speed multiplier. Monthly bookkeeping runs once per whole month crossed. */
    update(dt, speed) {
        if (this.ended || speed <= 0) return;
        const dm = dt * speed / SECONDS_PER_MONTH;
        this.grow(dm);
        this.month += dm;
        let guard = 0;
        while (Math.floor(this.month) > this.lastMonthInt && guard++ < 24) { this.lastMonthInt++; this.monthly(); }
        if (this.year > END_YEAR) { this.month = (END_YEAR - START_YEAR + 1) * 12 - 0.001; this.ended = true; this.emit('century'); }
    }

    /** Continuous growth: progress toward a new storey, construction sites rising, redevelopment into the new decade. */
    grow(dm) {
        const era = this.era;
        for (let id = 0; id < this.lots.length; id++) {
            const L = this.lots[id]; if (!L.z || L.lm) continue;
            if (L.c >= 0) {   // construction site
                const before = Math.floor(L.c * 4); L.c += dm / (1.2 + L.t * 0.18);
                if (L.c >= 1) { L.c = -1; L.f = L.t; L.e = era.decade; L.p = 0; L.decay = false; this.stats.built++; this.emit('lot', id, 'built'); }
                else if (Math.floor(L.c * 4) !== before) this.emit('lot', id, 'stage');
                continue;
            }
            const d = this.demand[L.z] ?? 0;
            if (L.f === 0) { if (d > -0.15) { L.p += dm * (0.45 + d) * 0.9 * L.lv; if (L.p >= 1) this.startConstruction(id, this.baseFloors(L)); } continue; }
            if (d > 0.04) {
                L.p += dm * d * 0.32 * L.lv * (0.6 + this.happiness / 125);
                if (L.p >= 1) { L.p = 0; const max = this.maxFloors(L); if (L.f < max) this.startConstruction(id, Math.min(max, L.f + 1 + Math.round(d * 2))); }
            }
            // redevelopment: an old building on valuable land is rebuilt in the style of the day (unless it is a protected landmark)
            const age = era.decade - L.e;
            if (!L.keep && age >= 20 && L.lv > 0.7 && d > 0.2 && !(L.z === 'J' && this.year >= 2016)) {
                if (this.r01(id, Math.floor(this.month * 4)) < dm * 0.012 * (age / 20) * (1 + this.fx.heightMul * 3)) this.startConstruction(id, Math.max(L.f, Math.min(this.maxFloors(L), L.f + 2)));
            }
            if (d < -0.55) { if (!L.decay && this.r01(id, Math.floor(this.month)) < dm * 0.05) { L.decay = true; this.emit('lot', id, 'decay'); } }
            else if (L.decay && d > 0.1) { L.decay = false; this.emit('lot', id, 'restored'); }
        }
    }
    r01(a, b) { let h = (this.seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }
    startConstruction(id, target) { const L = this.lots[id]; L.t = Math.max(1, target); L.c = 0; L.p = 0; this.emit('lot', id, 'construct'); }
    baseFloors(L) { const [a, b] = this.era.heights; if (L.z === 'I') return 2; if (L.z === 'J') return 2; return Math.max(2, Math.round(a * (0.4 + L.lv * 0.5))); }
    maxFloors(L) {
        const [a, b] = this.era.heights, hm = 1 + this.fx.heightMul;
        if (L.z === 'I') return 3 + (L.lv > 0.8 ? 1 : 0);
        if (L.z === 'J') return Math.min(6, 2 + Math.round(L.lv * 3));
        return Math.max(2, Math.round((a + (b - a) * clamp(L.lv, 0, 1.2)) * hm * (L.z === 'C' ? 1.1 : 1)));
    }

    /** The month's books: population, jobs, demand, money, happiness, crime, jazz, events, achievements. */
    monthly() {
        const era = this.era;
        if (era.decade !== this.eraDecade) { this.eraDecade = era.decade; this.emit('era', era); }
        this.fireEvents();
        this.recompute();
        const em = this.eraMoney, s = this.services;
        let income = (this.pop * 1.9 + this.jobs * 1.2) * this.tax * em;
        income += this.floors('J') * 160 * (0.5 + this.jazz / 100) * (this.prohibition ? 1.5 : 1) * em;
        let expenses = 0; for (const k of Object.keys(SERVICES)) expenses += s[k] * this.pop * SERVICES[k].cost * em * (1 + this.fx.serviceCost);
        expenses += 5000 * em;   // the landmarks' upkeep
        expenses += (this.floors('R') + this.floors('C') + this.floors('I') + this.floors('J')) * 30 * em;   // streets, water, light: every storey costs upkeep
        if (this.money < 0) expenses += -this.money * 0.01;   // interest on the city's debt
        this.money += income - expenses; this.ledger = { income: Math.round(income), expenses: Math.round(expenses), net: Math.round(income - expenses) };
        const unemp = this.unemployment, iShare = this.floors('I') / Math.max(1, this.floors('R') + this.floors('C') + this.floors('I'));
        let ht = 55 + this.fx.happy - (this.tax - 0.09) * 300 - unemp * 60 - this.crime * 0.25 + this.jazz * 0.12 + 4 - iShare * 25;
        for (const k of Object.keys(SERVICES)) ht += (Math.min(s[k], 1.3) - 0.8) * SERVICES[k].w;
        if (this.money < 0) ht -= 6;
        const ct = 25 + (this.prohibition ? 15 : 0) + unemp * 40 - (Math.min(s.police, 1.4) - 0.8) * 30;
        const jt = 8 + Math.min(45, this.floors('J') * 1.2) + (Math.min(s.culture, 1.5) - 0.8) * 25 + this.happiness * 0.1 + this.fx.jazzBoost;
        this.happiness = clamp(this.happiness + (ht - this.happiness) * 0.3, 0, 100);
        this.crime = clamp(this.crime + (ct - this.crime) * 0.3, 0, 100);
        this.jazz = clamp(this.jazz + (jt - this.jazz) * 0.15, 0, 100);
        for (const k of ['demandR', 'demandC', 'demandI', 'demandJ', 'happy']) this.fx[k] *= 0.97;
        this.fx.jazzBoost = (this.fx.jazzBoost || 0) * 0.98;
        if (this.monthOfYear === 0) { this.recomputeLandValue(); this.history.push({ y: this.year, pop: Math.round(this.pop), money: Math.round(this.money), h: Math.round(this.happiness), jazz: Math.round(this.jazz), stars: this.stars }); }
        this.stats.peakPop = Math.max(this.stats.peakPop, this.pop);
        this.emit('month');
    }
    recompute() {
        const occ = 0.75 + 0.25 * this.happiness / 100;
        this.pop = this.floors('R') * this.perFloorR * occ;
        const iF = this.year >= 1990 ? 0.55 : this.year >= 1970 ? 0.75 : 1;
        this.jobsC = this.floors('C') * JOBS_PER_FLOOR.C; this.jobsI = this.floors('I') * JOBS_PER_FLOOR.I * iF; this.jobsJ = this.floors('J') * JOBS_PER_FLOOR.J;
        this.jobs = this.jobsC + this.jobsI + this.jobsJ;
        const workers = Math.max(1, this.pop * 0.46);
        this.unemployment = clamp((workers - this.jobs) / workers, 0, 1);
        // the workforce wants a mix of jobs: factories early, offices and shops as the century turns post-industrial
        const iShareWanted = this.year >= 1990 ? 0.15 : this.year >= 1970 ? 0.25 : this.year >= 1941 && this.year < 1946 ? 0.45 : 0.36;
        const wantC = workers * (0.94 - iShareWanted), wantI = workers * iShareWanted;
        const fx = this.fx;
        this.demand = {
            R: clamp(0.25 + (this.jobs - workers) / workers * 1.8 + (this.happiness - 50) / 150 + fx.demandR, -1, 1),
            C: clamp(0.1 + (wantC - this.jobsC) / Math.max(1, wantC) * 1.4 + this.jazz / 400 + fx.demandC, -1, 1),
            I: clamp(0.05 + (wantI - this.jobsI) / Math.max(1, wantI) * 1.2 + fx.demandI, -1, 1),
            J: clamp(0.3 + (this.jazz - 30) / 60 + (this.happiness - 50) / 200 - this.jobsJ / Math.max(1, this.pop * 0.012) * 0.5 + fx.demandJ, -1, 1),
        };
    }
    recomputeLandValue() {
        const geo = this.lots.map((_, i) => lotGeom(i)), park = blockCenter(LANDMARKS.park.bx, LANDMARKS.park.bz);
        for (let i = 0; i < this.lots.length; i++) {
            const g = geo[i], L = this.lots[i]; let v = 1 - Math.hypot(g.x, g.z) / 100 * 0.7;
            if (Math.hypot(g.x - park.x, g.z - park.z) < 24) v += 0.12;
            let j = 0, ind = 0;
            for (let k = 0; k < this.lots.length; k++) { const M = this.lots[k]; if (!M.z || M.f === 0 || k === i) continue; const dd = Math.hypot(geo[k].x - g.x, geo[k].z - g.z); if (dd < 10) { if (M.z === 'J') j++; if (M.z === 'I') ind++; } }
            v += Math.min(0.16, j * 0.08) - Math.min(0.3, ind * 0.15) * (L.z === 'I' ? 0.2 : 1) + this.fx.landValue;
            L.lv = clamp(v, 0.2, 1.3);
        }
    }
    fireEvents() {
        for (const ev of EVENTS) {
            if (ev.year > this.year || this.fired.includes(ev.year)) continue;
            this.fired.push(ev.year); const f = ev.fx || {};
            if (f.jazz) { this.jazz = clamp(this.jazz + f.jazz, 0, 100); this.fx.jazzBoost = (this.fx.jazzBoost || 0) + f.jazz * 0.6; }
            if (f.demandR) this.fx.demandR += f.demandR; if (f.demandC) this.fx.demandC += f.demandC; if (f.demandI) this.fx.demandI += f.demandI;
            if (f.happiness) this.fx.happy += f.happiness; if (f.crime) this.crime = clamp(this.crime + f.crime, 0, 100);
            if (f.budgetMul && this.money > 0) this.money *= f.budgetMul;
            if (f.heightMul) this.fx.heightMul += f.heightMul; if (f.serviceCost) this.fx.serviceCost = f.serviceCost; if (f.landValue) this.fx.landValue += f.landValue;
            if (ev.year >= 1980 && this.fx.serviceCost && ev.year !== 1975) this.fx.serviceCost = 0;
            this.news.push({ year: ev.year, title: ev.title, text: ev.text }); this.emit('event', ev);
        }
    }

    // ── mayor's tools ───────────────────────────────────────────────────────────────────────────────────────────────
    /** zone a lot: 'R'|'C'|'I'|'J' or null (clear); returns {ok, why} */
    zone(id, z) {
        const L = this.lots[id]; if (!L || L.lm) return { ok: false, why: 'landmark' };
        if (L.z === z) return { ok: false, why: 'same' };
        if (z && L.f > 0 && L.z && L.z !== z && L.keep) return { ok: false, why: 'protected' };
        const cost = Math.round(ZONE_COST * this.eraMoney * (L.f > 0 ? 2 : 1));
        if (z && this.money < cost) return { ok: false, why: 'funds', cost };
        if (z) this.money -= cost;
        const hadBuilding = L.f > 0 || L.c >= 0;
        L.z = z; L.p = 0; L.decay = false;
        if (!z) { L.f = 0; L.c = -1; L.keep = false; }
        else if (hadBuilding) { L.f = 0; L.c = -1; this.startConstruction(id, this.baseFloors(L)); }
        if (z) this.stats.zoned++;
        this.emit('lot', id, 'zoned'); return { ok: true, cost: z ? cost : 0 };
    }
    protect(id) { const L = this.lots[id]; if (!L || L.lm || !L.z || L.f === 0) return { ok: false }; L.keep = !L.keep; this.stats.protectedCount = this.lots.filter((x) => x.keep).length; this.emit('lot', id, 'protect'); return { ok: true, keep: L.keep }; }
    setTax(t) { this.tax = clamp(Math.round(t * 1000) / 1000, 0, 0.2); }
    setService(k, v) { if (k in this.services) this.services[k] = clamp(v, 0, 1.5); }
    recordTalk() { this.stats.talks++; }
    recordClub(id) { if (!this.stats.clubsVisited.includes(id)) this.stats.clubsVisited.push(id); }

    /** The Mayor Rating: stars 1..5 by halves (happiness, jazz culture, the books, growth). */
    get score() {
        const bs = clamp(0.5 + this.money / (2_000_000 * this.eraMoney), 0, 1) - (this.money < 0 ? 0.3 : 0);
        const gs = clamp(this.pop / (500000 * (1 + (this.year - START_YEAR) * 0.04)), 0, 1.2) / 1.2;
        return clamp(0.35 * this.happiness / 100 + 0.25 * this.jazz / 100 + 0.2 * bs + 0.2 * gs, 0, 1);
    }
    get stars() { return clamp(Math.round((1 + this.score * 4.4) * 2) / 2, 1, 5); }
    get tallest() { let t = 0; for (const L of this.lots) if (L.z && L.z !== 'I') t = Math.max(t, L.f); return t; }

    // ── saves ───────────────────────────────────────────────────────────────────────────────────────────────────────
    toJSON() {
        return { v: VERSION, seed: this.seed, month: this.month, lastMonthInt: this.lastMonthInt, money: this.money, tax: this.tax, services: { ...this.services }, happiness: this.happiness, jazz: this.jazz, crime: this.crime,
            fx: { ...this.fx }, fired: [...this.fired], news: this.news.slice(-40), history: this.history.slice(), stats: JSON.parse(JSON.stringify(this.stats)), perFloorR: this.perFloorR, initialClubs: this.initialClubs, eraDecade: this.eraDecade, ended: this.ended,
            lots: this.lots.map((L) => [L.z || '', L.f, L.t, +L.p.toFixed(4), +L.c.toFixed(4), L.e, L.s, L.keep ? 1 : 0, L.decay ? 1 : 0]) };
    }
    load(o) {
        if (!o || !Array.isArray(o.lots) || o.lots.length !== this.lots.length) return false;
        for (const k of ['seed', 'month', 'lastMonthInt', 'money', 'tax', 'happiness', 'jazz', 'crime', 'perFloorR', 'initialClubs', 'eraDecade', 'ended']) if (k in o) this[k] = o[k];
        this.services = { ...this.services, ...o.services }; this.fx = { ...this.fx, ...o.fx }; this.fired = o.fired || []; this.news = o.news || []; this.history = o.history || []; this.stats = { ...this.stats, ...o.stats };
        o.lots.forEach((a, i) => { const L = this.lots[i]; L.z = a[0] || null; L.f = a[1]; L.t = a[2]; L.p = a[3]; L.c = a[4]; L.e = a[5]; L.s = a[6]; L.keep = !!a[7]; L.decay = !!a[8]; });
        this.recomputeLandValue(); this.recompute(); this.emit('reset'); return true;
    }
    hashState() { const s = JSON.stringify(this.toJSON()); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
}

// ── Keys to the City (achievements) and the Hall of Mayors ─────────────────────────────────────────────────────────
export const KEYS = [
    { id: 'first_club', name: 'Opening Night', desc: 'Zone a new jazz club and watch it open.', test: (s) => s.count('J') > s.initialClubs },
    { id: 'million', name: 'The Million Mark', desc: 'Reach a population of 1,000,000.', test: (s) => s.pop >= 1e6 },
    { id: 'two_million', name: 'Metropolis', desc: 'Reach a population of 2,000,000.', test: (s) => s.pop >= 2e6 },
    { id: 'flush', name: 'Flush Treasury', desc: 'Hold $5,000,000 in the city account.', test: (s) => s.money >= 5e6 },
    { id: 'crash_proof', name: 'Crash-Proof', desc: 'Stay in the black through 1930.', test: (s) => s.year >= 1931 && s.money > 0 },
    { id: 'jazz_capital', name: 'Jazz Capital of the World', desc: 'Raise jazz culture to 80.', test: (s) => s.jazz >= 80 },
    { id: 'happy_town', name: 'Happy Town', desc: 'Raise happiness to 85.', test: (s) => s.happiness >= 85 },
    { id: 'five_star', name: 'Five-Star Mayor', desc: 'Earn a five-star Mayor Rating.', test: (s) => s.stars >= 5 },
    { id: 'skyline', name: 'Skyline', desc: 'Grow a building twenty storeys tall.', test: (s) => s.tallest >= 20 },
    { id: 'keeper', name: 'Keeper of the Old Town', desc: 'Protect ten buildings as landmarks.', test: (s) => s.stats.protectedCount >= 10 },
    { id: 'night_owl', name: 'Night Owl', desc: 'Visit five different clubs after dark.', test: (s) => s.stats.clubsVisited.length >= 5 },
    { id: 'talker', name: 'Man (or Woman) of the People', desc: 'Talk with twenty-five citizens on the street.', test: (s) => s.stats.talks >= 25 },
    { id: 'builder', name: 'Ground Breaker', desc: 'See one hundred buildings completed.', test: (s) => s.stats.built >= 100 },
    { id: 'century', name: 'A Century in Swing', desc: 'Govern JazzTown all the way to 2020.', test: (s) => s.ended || s.year >= 2020 },
];

/** Headless self-check: a century of default policy must grow, keep finite books, cross every decade, fire every event
 *  and survive a save round trip. Node runs this in the battery (tools/selfcheck_light.mjs). */
export function selfCheck() {
    const checks = [], s = new CitySim(1910);
    let eras = 0, events = 0, lots = 0; s.on('era', () => eras++).on('event', () => events++).on('lot', () => lots++);
    const pop0 = s.pop;
    if (Math.abs(pop0 - 500000) > 60000) checks.push(`1910 population ${Math.round(pop0)} is not ~500,000`);
    // a light-touch mayor: zone a ring of empty lots every decade so the city has room
    for (let m = 0; m < 111 * 12; m++) {
        if (m % 120 === 6) { let n = 0; for (let id = 0; id < s.lots.length && n < 30; id++) { const L = s.lots[id]; if (!L.z && !L.lm) { const r = s.r01(id, m); s.zone(id, r < 0.55 ? 'R' : r < 0.8 ? 'C' : r < 0.92 ? 'J' : 'I'); n++; } } }
        for (let k = 0; k < 4; k++) s.update(SECONDS_PER_MONTH / 4, 1);
        if (!Number.isFinite(s.money) || !Number.isFinite(s.pop)) { checks.push(`non-finite books at month ${m}`); break; }
    }
    if (!(s.pop > pop0 * 1.5)) checks.push(`a century grew population only to ${Math.round(s.pop)} from ${Math.round(pop0)}`);
    if (eras < ERAS.length - 1) checks.push(`crossed ${eras} decades, expected ${ERAS.length - 1}`);
    if (events !== EVENTS.length) checks.push(`fired ${events} events of ${EVENTS.length}`);
    if (!s.ended) checks.push('the century never ended');
    if (!(s.stars >= 1 && s.stars <= 5)) checks.push(`stars ${s.stars} out of range`);
    if (lots < 50) checks.push(`only ${lots} lot changes in a century`);
    const h = s.hashState(), t = new CitySim(7); t.load(JSON.parse(JSON.stringify(s.toJSON())));
    if (t.hashState() !== h) checks.push('save round trip changed the state');
    if (s.errors?.length) checks.push('listener errors: ' + s.errors[0]);
    return { ok: checks.length === 0, checks, pop: Math.round(s.pop), money: Math.round(s.money), stars: s.stars, jazz: Math.round(s.jazz), happiness: Math.round(s.happiness), tallest: s.tallest, built: s.stats.built };
}
