// city.js — JazzTown CityLifer v3.00 (Claude, 2026-12-02). Turns the sim's lots into the 3D city.
// The city is cut into 2x2-block CHUNKS; a chunk is rebuilt only when one of its lots changes (zoned, a storey added,
// a site's scaffold rising) or the decade turns, a few per frame so nothing hitches. Every building keeps the style of
// the decade it was BUILT in, so the century layers up: Edwardian brick beside deco towers beside glass.
// Static per decade: streets, lane paint, the streetcar rails and catenary, period utility poles and wires, the river,
// its steel truss bridge, lamp-glow pools. Signs from every chunk are drawn from one canvas atlas.
import * as THREE from 'three';
import { GRID, LANDMARKS, lotGeom, blockCenter, landmarkAt } from './sim.js';
import { ERAS, eraFor, ZONES } from './eras.js';
import { rng, pick, Merger, box, cyl, roundedBox, sph, disposeTree } from './util.js';
import * as M from './models.js';

const P = GRID.PITCH, HALF = (GRID.bx * P) / 2, SW = GRID.SIDEWALK, PAD = GRID.BLOCK / 2 + SW;
export const CITY_HALF = HALF;
export const RIVER_Z = HALF + 2.2;
export const CLUBS = ['THE BLUE NOTE', 'COTTON CLUB', 'THE VELVET DOOR', 'SAVOY BALLROOM', 'BIRDLAND', 'THE SPOTLITE', "MINTON'S", 'THE ROYAL ROOST', 'HOT HOUSE', 'SMALLS', 'THE DOWNBEAT', "KELLY'S STABLE", 'THE GREEN MILL', 'THE BLACK CAT', 'LEVEE LOUNGE', 'THE SUGAR HILL'];
const SHOPS = ['DRY GOODS', 'BAKERY', 'TAILOR', 'HARDWARE', 'PHARMACY', 'RECORDS', 'DINER', 'HATTER', 'BARBER', 'NEWS', 'DELICATESSEN', 'CAFE', 'FLORIST', 'JEWELER', 'BOOKS', 'MUSIC SHOP'];
const GHOSTS = ["DR. PIPPIN'S TONIC", 'MAPLE LEAF FLOUR', 'VELVET COFFEE', 'GOLD DUST CORN', 'HOTCHKISS CIGARS', 'BLUE RIBBON SOAP', 'RIVERBOAT ALE', 'STAR LAUNDRY'];
export const clubName = (seed) => CLUBS[(seed >>> 3) % CLUBS.length];

// ── the sign atlas: every sign in the city drawn once into one canvas ──────────────────────────────────────────────
class SignAtlas {
    constructor() {
        this.rects = new Map(); this.ok = typeof document !== 'undefined';
        if (!this.ok) return;
        const S = 2048, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d');
        let cx = 0, cy = 0, rowH = 0;
        const put = (key, w, h, draw) => { if (cx + w > S) { cx = 0; cy += rowH; rowH = 0; } x.save(); x.translate(cx, cy); draw(x, w, h); x.restore(); this.rects.set(key, [cx / S, 1 - (cy + h) / S, w / S, h / S]); cx += w; rowH = Math.max(rowH, h); };
        const panel = (bg, fg, border, glow, font) => (text) => (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); }
            g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; if (glow) { g.shadowColor = glow; g.shadowBlur = 18; } g.fillStyle = fg;
            let size = parseInt(font.match(/(\d+)px/)[1], 10); while (g.measureText(text).width > w - 24 && size > 12) { size -= 2; g.font = font.replace(/\d+px/, size + 'px'); } g.fillText(text, w / 2, h / 2 + 3); };
        CLUBS.forEach((t) => put('club:' + t, 512, 72, panel('#14060f', '#ffe08a', '#c9a24b', '#ffb347', 'bold 50px Georgia, serif')(t)));
        SHOPS.forEach((t) => put('shop:' + t, 512, 72, panel('#f3ead2', '#3a2416', '#3a2416', null, 'bold 46px Georgia, serif')(t)));
        ['THE JAZZTOWN CITY HALL', 'CITY HALL', 'UNION STATION'].forEach((t) => put('civic:' + t, 1024, 72, panel('#e3dccb', '#3a3020', null, null, 'bold 52px Georgia, serif')(t)));
        put('sale', 256, 128, (g, w, h) => { g.fillStyle = '#f3ead2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9e2a2b'; g.lineWidth = 8; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#9e2a2b'; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.fillText('FOR SALE', w / 2, 58); g.font = '22px Georgia, serif'; g.fillStyle = '#3a2416'; g.fillText('SEE THE MAYOR', w / 2, 98); });
        for (const col of ['#ff4fb0', '#34e7ff', '#ffd36a', '#7dff8a']) put('blade:' + col, 96, 384, (g, w, h) => { g.fillStyle = '#16060f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd36a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
            g.shadowColor = col; g.shadowBlur = 20; g.fillStyle = col; g.font = 'bold 66px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; 'JAZZ'.split('').forEach((ch, i) => g.fillText(ch, w / 2, 58 + i * 88)); });
        GHOSTS.forEach((t) => put('ghost:' + t, 512, 256, (g, w, h) => { g.fillStyle = 'rgba(120,70,50,1)'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.55; g.fillStyle = '#efe3c2'; g.font = 'bold 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
            const words = t.split(' '); const mid = Math.ceil(words.length / 2); g.fillText(words.slice(0, mid).join(' '), w / 2, h * 0.36); g.fillText(words.slice(mid).join(' '), w / 2, h * 0.66); g.globalAlpha = 0.35; g.strokeStyle = '#efe3c2'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28); }));
        this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.tex.flipY = true;
        this.mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0.05, side: THREE.DoubleSide });
        this.glowMat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0.2, side: THREE.DoubleSide });
        this.matGhost = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.95, transparent: true, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
    }
    keyFor(s) {
        if (s.kind === 'shop') return 'shop:' + SHOPS[(s.seed >>> 5) % SHOPS.length];
        if (s.kind === 'marquee') return 'club:' + clubName(s.seed);
        if (s.kind === 'blade') return 'blade:' + ['#ff4fb0', '#34e7ff', '#ffd36a', '#7dff8a'][(s.seed >>> 7) % 4];
        if (s.kind === 'ghost') return 'ghost:' + GHOSTS[(s.seed >>> 4) % GHOSTS.length];
        if (s.kind === 'civic') return 'civic:' + s.text;
        return 'sale';
    }
    /** one mesh per material for a list of signs */
    build(signs) {
        if (!this.ok || !signs.length) return null;
        const groups = { glow: [], plain: [], ghost: [] };
        for (const s of signs) groups[s.kind === 'ghost' ? 'ghost' : (s.kind === 'marquee' || s.kind === 'blade') ? 'glow' : 'plain'].push(s);
        const out = new THREE.Group();
        for (const [k, list] of Object.entries(groups)) {
            if (!list.length) continue;
            const pos = [], uv = [], nor = [], idx = [];
            for (const s of list) {
                const r = this.rects.get(this.keyFor(s)); if (!r) continue;
                const c = Math.cos(s.ry), sn = Math.sin(s.ry), hw = s.w / 2, hh = s.h / 2, b = pos.length / 3;
                const corner = (u, v) => { pos.push(s.x + u * c, s.y + v, s.z - u * sn); nor.push(sn, 0, c); };
                corner(-hw, -hh); corner(hw, -hh); corner(hw, hh); corner(-hw, hh);
                uv.push(r[0], r[1], r[0] + r[2], r[1], r[0] + r[2], r[1] + r[3], r[0], r[1] + r[3]);
                idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
            }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
            const m = new THREE.Mesh(g, k === 'glow' ? this.glowMat : k === 'ghost' ? this.matGhost : this.mat); m.userData.signs = list.length; out.add(m);
        }
        return out;
    }
}

export class City {
    constructor(scene, sim) {
        this.scene = scene; this.sim = sim; this.root = new THREE.Group(); this.root.name = 'city'; scene.add(this.root);
        this.atlas = new SignAtlas();
        this.chunks = new Map(); this.dirty = new Set(); this.colliders = []; this.clubs = []; this.smokeSrc = []; this.tris = 0; this.draws = 0;
        this.decade = null; this.static = null; this.buildMs = 0; this.rebuilds = 0;
        for (let cz = 0; cz < GRID.bz / 2; cz++) for (let cx = 0; cx < GRID.bx / 2; cx++) this.chunks.set(cx + ',' + cz, { cx, cz, group: null, colliders: [], clubs: [], smoke: [] });
        this.makeOverlay(); this.makeSmoke(); this.makeGlow();
        sim.on('lot', (id) => this.markLot(id)).on('reset', () => this.rebuildAll()).on('era', () => this.rebuildAll());
    }
    chunkKeyOfLot(id) { const g = lotGeom(id); return Math.floor(g.bx / 2) + ',' + Math.floor(g.bz / 2); }
    markLot(id) { this.dirty.add(this.chunkKeyOfLot(id)); this.overlayDirty = true; }
    rebuildAll() { for (const k of this.chunks.keys()) this.dirty.add(k); this.overlayDirty = true; }

    /** Call every frame: rebuild dirty chunks within a time budget (all of them if `force`). */
    viewEra() { return this.previewDecade ? eraFor(this.previewDecade) : this.sim.era; }
    update(dt, t, nightK, force = false) {
        const era = this.viewEra();
        if (this.decade !== era.decade) { this.decade = era.decade; this.buildStatic(era); this.rebuildAll(); }
        const t0 = performance.now();
        for (const k of [...this.dirty]) {
            this.dirty.delete(k); this.buildChunk(this.chunks.get(k));
            if (!force && performance.now() - t0 > 12) break;
        }
        if (this.overlayDirty && this.overlay.visible) this.updateOverlay();
        this.stepSmoke(dt, nightK);
        this.glow.material.opacity = 0.55 * nightK;
        if (this.atlas.ok) { this.atlas.glowMat.emissiveIntensity = 0.25 + 1.6 * nightK; this.atlas.mat.emissiveIntensity = 0.04 + 0.35 * nightK; }
    }
    get pending() { return this.dirty.size; }

    buildChunk(ch) {
        const t0 = performance.now(), sim = this.sim, era = this.viewEra();
        if (ch.group) { this.root.remove(ch.group); disposeTree(ch.group); }
        const G = new Merger(), signs = [], colliders = [], clubs = [], smoke = [];
        for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) {
            const bx = ch.cx * 2 + dx, bz = ch.cz * 2 + dz, c = blockCenter(bx, bz), R = rng((bx * 31 + bz * 17 + 5) * 977 + era.decade);
            G.add(0xb9b2a4, roundedBox(GRID.BLOCK + SW * 2, M.BASE_Y, GRID.BLOCK + SW * 2, 1, 0.1), c.x, M.BASE_Y / 2, c.z);   // sidewalk slab + curb
            this.streetFurniture(G, era, bx, bz, c, R, sim);
            const lm = landmarkAt(bx, bz);
            if (lm === 'hall') { const r = M.addCityHall(G, c.x, c.z, GRID.BLOCK, signs); colliders.push(aabb(c.x, c.z + 0.3, r.w, r.d)); continue; }
            if (lm === 'station') { const r = M.addStation(G, c.x, c.z, GRID.BLOCK, signs); colliders.push(aabb(c.x, c.z, r.w, r.d)); continue; }
            if (lm === 'park') { const r = M.addPark(G, c.x, c.z, GRID.BLOCK, R); this.bandstand = r.bandstand; colliders.push(aabb(r.bandstand.x, r.bandstand.z, r.bandstand.r * 2, r.bandstand.r * 2)); colliders.push(aabb(c.x, c.z, 3.2, 3.2)); continue; }
            for (let k = 0; k < 6; k++) {
                const id = sim.lotIndex(bx, bz, k % 3, Math.floor(k / 3)), L = sim.lots[id], g = lotGeom(id);
                if (L.c >= 0) { M.addConstruction(G, g.x, g.z, g.w, g.d, L.t, Math.max(0.08, L.c), L.s); colliders.push(aabb(g.x, g.z, g.w + 0.6, g.d + 0.6)); continue; }
                if (L.f > 0 && L.z) {
                    // a building keeps the decade it was built in; the decades tutorial previews the whole city in one decade
                    const pv = this.previewDecade, bEra = pv ? era : eraFor(L.e), fl = pv ? Math.max(L.f, Math.round(L.f * (0.55 + era.heights[1] / 16))) : L.f;
                    const out = M.addBuilding(G, bEra, g.x, g.z, g.w, g.d, fl, L.z, g.face, L.s, { sides: g.sides, decay: L.decay });
                    signs.push(...out.signs); colliders.push(aabb(g.x, g.z, g.w + 0.1, g.d + 0.1));
                    const rot = g.face * Math.PI / 2, co = Math.cos(rot), si = Math.sin(rot);
                    for (const s of out.smoke) smoke.push({ x: g.x + s.lx * co + s.lz * si, y: M.BASE_Y + s.ly, z: g.z - s.lx * si + s.lz * co });
                    if (L.z === 'J') { const fz = g.face === 0 ? 1 : -1; clubs.push({ id, name: clubName(L.s), x: g.x, z: g.z + fz * (g.d / 2 + 1.0), door: { x: g.x, z: g.z + fz * (g.d / 2 + 0.4) }, face: g.face, floors: L.f }); }
                    continue;
                }
                if (L.z) { M.addVacant(G, g.x, g.z, g.w, g.d, L.s, signs, g.face); continue; }
                // unzoned land: rough grass and a tree or two
                G.add(0x6d8f4e, box(g.w * 0.96, 0.03, g.d * 0.96), g.x, M.BASE_Y + 0.015, g.z);
                const RR = rng(L.s); if (RR() < 0.7) M.addTree(G, g.x + (RR() - 0.5) * g.w * 0.5, g.z + (RR() - 0.5) * g.d * 0.5, RR);
            }
        }
        const group = G.build(M.MATS); group.name = 'chunk ' + ch.cx + ',' + ch.cz;
        const sm = this.atlas.build(signs); if (sm) group.add(sm);
        this.root.add(group); ch.group = group; ch.colliders = colliders; ch.clubs = clubs; ch.smoke = smoke;
        this.colliders = [...this.chunks.values()].flatMap((c) => c.colliders);
        this.clubs = [...this.chunks.values()].flatMap((c) => c.clubs);
        this.smokeSrc = [...this.chunks.values()].flatMap((c) => c.smoke);
        let tris = 0, draws = 0; for (const c of this.chunks.values()) { if (!c.group) continue; c.group.traverse((n) => { if (n.isMesh) { draws++; tris += n.isInstancedMesh ? n.count * 12 : (n.geometry.index ? n.geometry.index.count / 3 : n.geometry.attributes.position.count / 3); } }); }
        this.tris = Math.round(tris); this.draws = draws; this.rebuilds++; this.buildMs = performance.now() - t0;
    }

    streetFurniture(G, era, bx, bz, c, R, sim) {
        const e = GRID.BLOCK / 2 + SW * 0.55, mid = [[-e, -e, 0], [e, -e, 0], [e, e, 0], [-e, e, 0], [0, -e, 1], [0, e, 1], [-e, 0, 2], [e, 0, 2]];
        for (const [dx, dz] of mid) { const ry = Math.abs(dz) >= e - 0.01 && Math.abs(dx) < e - 0.01 ? (dz > 0 ? 0 : Math.PI) : (dx > 0 ? Math.PI / 2 : -Math.PI / 2); M.addLamp(G, era, c.x + dx, c.z + dz, ry); }
        if (era.decade >= 1920) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.addTrafficLight(G, c.x + sx * (e + 0.25), c.z + sz * (e - 0.6), sz > 0 ? 0 : Math.PI, true), M.addTrafficLight(G, c.x + sx * (e - 0.6), c.z + sz * (e + 0.25), sx > 0 ? Math.PI / 2 : -Math.PI / 2, false);
        const trees = era.decade >= 1990 ? 6 : era.decade >= 1950 ? 3 : 2;
        for (let i = 0; i < trees; i++) { const side = i % 4, u = (R() - 0.5) * GRID.BLOCK * 0.8, o = GRID.BLOCK / 2 + SW * 0.5; const [x, z] = side === 0 ? [u, -o] : side === 1 ? [o, u] : side === 2 ? [u, o] : [-o, u]; M.addTree(G, c.x + x, c.z + z, R); }
        M.addHydrant(G, c.x + e - 1.2, c.z + e);
        if (R() < 0.6) M.addMailbox(G, c.x - e + 1.4, c.z - e, Math.PI, era.decade);
        if (R() < 0.45) M.addNewsstand(G, c.x + (R() < 0.5 ? -3 : 3), c.z + e, 0);
        if (era.decade >= 1930 && era.decade <= 2000 && R() < 0.35) M.addPhoneBooth(G, c.x - e, c.z + 3, -Math.PI / 2, era.decade);
        for (let i = 0; i < 3; i++) G.add(0x3a3a3f, cyl(0.28, 0.28, 0.02, 10), c.x + (R() - 0.5) * P * 0.9, 0.01, c.z + e + 2.2 * (R() < 0.5 ? 1 : -1));   // manholes
        if ((bx === 3 || bx === 4) && era.trolley && bz % 2 === 0) M.addTrolleyStop(G, c.x + (bx === 3 ? e : -e), c.z, bx === 3 ? Math.PI / 2 : -Math.PI / 2, era.decade);
    }

    /** Streets, lane paint, rails, catenary, utility wires, river, embankment, bridge, distant hills: once per decade. */
    buildStatic(era) {
        if (this.static) { this.root.remove(this.static); disposeTree(this.static); }
        const G = new Merger(), W = HALF * 2 + P;
        G.add(era.decade >= 1930 ? 0x3c3c40 : 0x5a554e, box(W, 0.02, W), 0, -0.01, 0);           // roadway: cobbles/macadam, then asphalt
        const lines = [];
        for (let i = 0; i <= GRID.bx; i++) lines.push(-HALF + i * P);
        if (era.decade >= 1920) for (const s of lines) for (let t = -HALF; t < HALF; t += 1.6) {
            if (Math.abs(((t + HALF) % P) - 0) < 3.2 || Math.abs(((t + HALF) % P) - P) < 3.2) continue;
            G.add(0xe8c547, box(0.08, 0.012, 0.8), s, 0.008, t + 0.4); G.add(0xe8c547, box(0.8, 0.012, 0.08), t + 0.4, 0.008, s);
        }
        if (era.decade >= 1930) for (const sx of lines) for (const sz of lines) for (const [dx, dz, along] of [[0, -2.4, 0], [0, 2.4, 0], [-2.4, 0, 1], [2.4, 0, 1]]) for (let k = -2; k <= 2; k++)
            G.add(0xe9e6dc, box(along ? 0.7 : 0.35, 0.012, along ? 0.35 : 0.7), sx + dx + (along ? 0 : k * 0.75), 0.009, sz + dz + (along ? k * 0.75 : 0));   // crosswalks
        if (era.trolley) {
            for (const tx of [-1.0, 1.0]) for (const rx of [-0.36, 0.36]) G.add(0x8a8a8f, box(0.07, 0.05, W - P), tx + rx, 0.02, 0);
            for (const tx of [-1.0, 1.0]) G.add(0x4a4540, box(1.0, 0.012, W - P), tx, 0.006, 0);
            for (let z = -HALF + P / 2; z <= HALF; z += P) { M.addCatenaryPole(G, -2.75, z, 1); M.addCatenaryPole(G, 2.75, z, -1); }
            for (const tx of [-1.0, 1.0]) G.add(0x1a1a1a, box(0.025, 0.025, W - P), tx, M.BASE_Y + 4.72, 0);   // the contact wires
        }
        if (era.decade <= 1950) for (const sz of lines.slice(1)) {   // overhead telegraph wires on the north side of every cross street
            for (let x = -HALF + P / 2; x <= HALF; x += P) M.addUtilityPole(G, x, sz - 2.55, Math.PI / 2, M.BASE_Y);   // cross-arms across the wires
            for (const e of [-0.7, -0.35, 0.35, 0.7]) G.add(0x1a1a1a, box(W - P, 0.02, 0.02), 0, M.BASE_Y + 5.95, sz - 2.55 - e);
        }
        G.add(0x6d7a5a, box(700, 0.02, 380), 0, -0.05, RIVER_Z - 190.6);                          // open country beyond the city (never over the river)
        // the river, its stone embankment with a rail, the steel truss bridge on the avenue, the far bank and hills
        G.add(0x9a8f7a, box(W + 60, 1.2, 1.2), 0, -0.45, RIVER_Z);
        for (let x = -HALF - 30; x < HALF + 30; x += 1.6) G.add(0x26262a, box(0.05, 0.6, 0.05), x, 0.45, RIVER_Z - 0.4);
        G.add(0x26262a, box(W + 60, 0.05, 0.05), 0, 0.75, RIVER_Z - 0.4);
        G.add('water', box(400, 0.05, 90), 0, -0.6, RIVER_Z + 45.6);
        G.add(0x6d8f4e, box(400, 0.6, 140), 0, -0.4, RIVER_Z + 160);
        this.addBridge(G, 0, RIVER_Z, 90, era);
        const RH = rng(77);
        for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r = 210 + RH() * 60; G.add(pick(RH, [0x6a7f8f, 0x75889a, 0x5f7383]), sph(20 + RH() * 25, 8, 5), Math.cos(a) * r, -6, Math.sin(a) * r, 0, 0, 0, 1.6, 0.6 + RH() * 0.5, 1.6); }
        const g = G.build(M.MATS, { castShadow: false }); g.name = 'static';
        g.traverse((n) => { if (n.isMesh) n.receiveShadow = true; });
        this.static = g; this.root.add(g);
    }
    addBridge(G, x, z0, len, era) {
        const steel = era.decade >= 1950 ? 0x4f6d7a : 0x5a4a3a, W = 7, H = 5;
        G.add(0x6f6a62, box(W, 0.4, len), x, 0.1, z0 + len / 2);                                 // deck
        G.add(0x3c3c40, box(W - 1.6, 0.02, len), x, 0.31, z0 + len / 2);
        for (let k = 1; k < 4; k++) G.add(0x9a8f7a, roundedBox(4, 4, 3, 1, 0.1), x, -2, z0 + k * len / 4);   // piers
        for (const s of [-1, 1]) {
            const tx = x + s * (W / 2 - 0.2);
            G.add(steel, box(0.25, 0.3, len), tx, 0.45, z0 + len / 2); G.add(steel, box(0.25, 0.3, len - 6), tx, H, z0 + len / 2);   // chords
            for (let zz = 0; zz <= len; zz += 3) {
                G.add(steel, box(0.16, H - 0.4, 0.16), tx, (H + 0.4) / 2 + 0.1, z0 + zz);
                if (zz < len) G.add(steel, box(0.1, Math.hypot(3, H - 0.4), 0.1), tx, (H + 0.4) / 2 + 0.1, z0 + zz + 1.5, ((zz / 3) % 2 ? 1 : -1) * Math.atan2(3, H - 0.4));
            }
        }
        for (let zz = 3; zz < len; zz += 6) G.add(steel, box(W - 0.3, 0.16, 0.16), x, H, z0 + zz);   // top struts
    }

    // ── zone overlay (mayor's map) ─────────────────────────────────────────────────────────────────────────────────
    makeOverlay() {
        const n = GRID.bx * GRID.bz * 6, g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
        const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false });
        this.overlay = new THREE.InstancedMesh(g, m, n); this.overlay.visible = false; this.overlay.renderOrder = 5; this.overlay.frustumCulled = false;
        const hl = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.5, 1));
        this.hover = new THREE.LineSegments(hl, new THREE.LineBasicMaterial({ color: 0xffe08a })); this.hover.visible = false;
        this.root.add(this.overlay, this.hover); this.overlayDirty = true;
    }
    setOverlay(on) { this.overlay.visible = on; if (on) this.updateOverlay(); if (!on) this.hover.visible = false; }
    updateOverlay() {
        const mtx = new THREE.Matrix4(), col = new THREE.Color();
        this.sim.lots.forEach((L, i) => {
            const g = lotGeom(i), h = L.lm ? 0 : Math.max(0.3, L.f * M.FLOOR + 0.6);
            mtx.makeScale(g.w, 1, g.d).setPosition(g.x, L.lm ? -50 : M.BASE_Y + (L.f > 0 ? h : 0.08), g.z);
            this.overlay.setMatrixAt(i, mtx);
            col.setHex(L.z ? ZONES[L.z].color : 0x777777); if (L.keep) col.lerp(new THREE.Color(0xffd36a), 0.5); if (L.decay) col.multiplyScalar(0.55);
            this.overlay.setColorAt(i, col);
        });
        this.overlay.instanceMatrix.needsUpdate = true; if (this.overlay.instanceColor) this.overlay.instanceColor.needsUpdate = true; this.overlayDirty = false;
    }
    setHover(id) {
        if (id == null || id < 0) { this.hover.visible = false; return; }
        const g = lotGeom(id), L = this.sim.lots[id], h = Math.max(0.5, L.f * M.FLOOR + 0.8);
        this.hover.visible = true; this.hover.position.set(g.x, M.BASE_Y + h / 2, g.z); this.hover.scale.set(g.w, h * 2, g.d);
    }
    /** world (x,z) -> lot id, or -1 for streets and landmarks */
    lotAt(x, z) {
        const bx = Math.floor((x + HALF) / P), bz = Math.floor((z + HALF) / P);
        if (bx < 0 || bz < 0 || bx >= GRID.bx || bz >= GRID.bz || landmarkAt(bx, bz)) return -1;
        const c = blockCenter(bx, bz), lx = x - c.x + GRID.BLOCK / 2, lz = z - c.z + GRID.BLOCK / 2;
        if (lx < 0 || lz < 0 || lx >= GRID.BLOCK || lz >= GRID.BLOCK) return -1;
        return this.sim.lotIndex(bx, bz, Math.min(2, Math.floor(lx / (GRID.BLOCK / 3))), Math.min(1, Math.floor(lz / (GRID.BLOCK / 2))));
    }

    // ── smoke from factory stacks, glow pools under lamps ──────────────────────────────────────────────────────────
    makeSmoke() {
        const N = 600, g = new THREE.BufferGeometry(); this.smokeN = N;
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(N), 1));
        this.smokeAge = new Float32Array(N).fill(99); this.smokeVel = new Float32Array(N * 3);
        const tex = softDot();
        this.smoke = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, map: tex, transparent: true, opacity: 0.5, depthWrite: false, color: 0x8a8580, sizeAttenuation: true }));
        this.smoke.frustumCulled = false; this.root.add(this.smoke); this.smokeNext = 0;
    }
    stepSmoke(dt, nightK) {
        const pos = this.smoke.geometry.attributes.position.array, A = this.smokeAge, V = this.smokeVel;
        if (this.smokeSrc.length) for (let e = 0; e < Math.min(6, this.smokeSrc.length); e++) {
            if (Math.random() > dt * 40 / Math.max(1, 6)) continue;
            const s = this.smokeSrc[(Math.random() * this.smokeSrc.length) | 0], i = this.smokeNext; this.smokeNext = (i + 1) % this.smokeN;
            A[i] = 0; pos[i * 3] = s.x; pos[i * 3 + 1] = s.y; pos[i * 3 + 2] = s.z; V[i * 3] = 0.4 + Math.random() * 0.3; V[i * 3 + 1] = 0.9 + Math.random() * 0.5; V[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
        }
        for (let i = 0; i < this.smokeN; i++) { if (A[i] > 8) { pos[i * 3 + 1] = -999; continue; } A[i] += dt; pos[i * 3] += V[i * 3] * dt; pos[i * 3 + 1] += V[i * 3 + 1] * dt * (1 - A[i] / 12); pos[i * 3 + 2] += V[i * 3 + 2] * dt; }
        this.smoke.geometry.attributes.position.needsUpdate = true; this.smoke.material.color.setHex(nightK > 0.5 ? 0x4a4744 : 0x8a8580);
    }
    makeGlow() {
        const pts = [], e = GRID.BLOCK / 2 + SW * 0.55;
        for (let bz = 0; bz < GRID.bz; bz++) for (let bx = 0; bx < GRID.bx; bx++) { const c = blockCenter(bx, bz); for (const [dx, dz] of [[-e, -e], [e, -e], [e, e], [-e, e], [0, -e], [0, e], [-e, 0], [e, 0]]) pts.push([c.x + dx * 1.12, c.z + dz * 1.12]); }
        const g = new THREE.PlaneGeometry(5, 5); g.rotateX(-Math.PI / 2);
        const m = new THREE.MeshBasicMaterial({ map: softDot(0xffd9a0), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc070 });
        this.glow = new THREE.InstancedMesh(g, m, pts.length); const mt = new THREE.Matrix4();
        pts.forEach(([x, z], i) => { mt.makeTranslation(x, M.BASE_Y + 0.02, z); this.glow.setMatrixAt(i, mt); });
        this.glow.renderOrder = 4; this.glow.frustumCulled = false; this.root.add(this.glow);
    }

    /** collision: push a circle (x,z,r) out of every building box; returns the corrected [x,z] */
    collide(x, z, r = 0.3) {
        for (const b of this.colliders) {
            const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1)), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
            if (d2 < r * r) { if (d2 < 1e-8) { const l = x - b.x0, rr = b.x1 - x, t = z - b.z0, bt = b.z1 - z, m = Math.min(l, rr, t, bt); if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r; else if (m === t) z = b.z0 - r; else z = b.z1 + r; } else { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; } }
        }
        const lim = HALF + 2; x = Math.max(-lim - 40, Math.min(lim + 40, x)); z = Math.max(-lim - 40, Math.min(RIVER_Z - 0.8 + (Math.abs(x) < 3 ? 92 : 0), z));
        return [x, z];
    }
    nearestClub(x, z) { let best = null, bd = 1e9; for (const c of this.clubs) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } } return best ? { club: best, d: bd } : null; }
}

function aabb(x, z, w, d) { return { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }; }
let _dot = new Map();
function softDot(hex = 0xffffff) {
    if (_dot.has(hex) || typeof document === 'undefined') return _dot.get(hex) || null;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const col = new THREE.Color(hex); const rgb = `${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0}`;
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.5, `rgba(${rgb},0.35)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); _dot.set(hex, t); return t;
}
