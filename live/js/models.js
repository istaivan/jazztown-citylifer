// models.js — JazzTown CityLifer v3.00 (Claude, 2026-12-02). Every model in the city, built the way Flight of the
// Flightless builds its HD fleet: low-poly parts with rounded/chamfered edges, REAL sub-parts (sills, lintels, muntins,
// cornice dentils, deco piers, brutalist fins, curtain-wall mullions, fire-escape rails, fenders, running boards,
// spoked wheels, hat brims, saxophone keys), greebles on every roof — then merged/instanced by util.Merger so a city of
// several hundred buildings still draws in a few hundred calls. v2.00 had one extruded polygon per block, a sphere per
// car and cones for people; nothing here is a plain box standing in for a thing.
import * as THREE from 'three';
import { rng, pick, shade, GLOSS, roundedBox, box, cyl, sph, hemi, cone, torus, lathe, Merger } from './util.js';

const TAU = Math.PI * 2;
export const FLOOR = 0.95;            // one storey in world units (a sim is ~1.1 tall)
export const BASE_Y = 0.15;           // block pads / sidewalks stand this high above the street

// ── shared materials (one set for the whole city; colours ride on vertex/instance colours) ─────────────────────────
const std = (o) => new THREE.MeshStandardMaterial(o);
export const MATS = {
    __vc: std({ vertexColors: true, roughness: 0.84, metalness: 0.04 }),
    __vcg: std({ vertexColors: true, roughness: 0.3, metalness: 0.5 }),
    __vci: std({ roughness: 0.84, metalness: 0.04 }),
    __vcgi: std({ roughness: 0.3, metalness: 0.5 }),
    win: std({ color: 0x1b2633, roughness: 0.12, metalness: 0.75 }),
    lit: std({ color: 0x2a2416, roughness: 0.4, emissive: 0xffc66b, emissiveIntensity: 0.15 }),
    litc: std({ color: 0x1e2630, roughness: 0.3, emissive: 0xdff0ff, emissiveIntensity: 0.12 }),
    shop: std({ color: 0x2a3644, roughness: 0.1, metalness: 0.5, emissive: 0xffc878, emissiveIntensity: 0.1 }),
    bulb: std({ color: 0x553300, roughness: 0.3, emissive: 0xffe08a, emissiveIntensity: 0.2 }),
    neon: std({ color: 0x220011, roughness: 0.4, emissive: 0xff3aa0, emissiveIntensity: 0 }),
    neon2: std({ color: 0x001a22, roughness: 0.4, emissive: 0x34e7ff, emissiveIntensity: 0 }),
    brass: std({ color: 0xc9a24b, roughness: 0.32, metalness: 0.85 }),
    metal: std({ color: 0x2b2b2e, roughness: 0.55, metalness: 0.65 }),
    chrome: std({ color: 0xd9d9d9, roughness: 0.18, metalness: 0.92 }),
    head: std({ color: 0xfff6d5, emissive: 0xfff2c0, emissiveIntensity: 0.2 }),
    tail: std({ color: 0x550000, emissive: 0xff2020, emissiveIntensity: 0.3 }),
    tlA: std({ color: 0x113311, emissive: 0x33ff66, emissiveIntensity: 1 }),   // traffic lights: A = north-south phase
    tlB: std({ color: 0x331111, emissive: 0xff3322, emissiveIntensity: 1 }),
    water: std({ color: 0x3a6f8f, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 }),
    clock: std({ color: 0xf3ead2, roughness: 0.6, emissive: 0xfff3d0, emissiveIntensity: 0.05 }),
};
for (const k of ['bulb', 'neon', 'neon2', 'head', 'tail', 'tlA', 'tlB', 'water']) MATS[k].userData.noShadow = true;
/** Night lighting for the whole city (0 = noon, 1 = deep night). */
export function setNight(k, t = 0, eraNeon = 1) {
    MATS.lit.emissiveIntensity = 0.12 + 0.95 * k; MATS.litc.emissiveIntensity = 0.1 + 0.8 * k; MATS.shop.emissiveIntensity = 0.06 + 0.5 * k;
    MATS.bulb.emissiveIntensity = 0.25 + 2.4 * k * (0.8 + 0.2 * Math.sin(t * 9));
    MATS.neon.emissiveIntensity = eraNeon * k * 2.4 * (0.85 + 0.15 * Math.sin(t * 13)); MATS.neon2.emissiveIntensity = eraNeon * k * 2.0;
    MATS.head.emissiveIntensity = 0.2 + 2.6 * k; MATS.tail.emissiveIntensity = 0.3 + 1.8 * k; MATS.clock.emissiveIntensity = 0.05 + 0.9 * k;
}
export function setTrafficPhase(nsGreen) {
    MATS.tlA.emissive.setHex(nsGreen ? 0x33ff66 : 0xff3322); MATS.tlA.color.setHex(nsGreen ? 0x113311 : 0x331111);
    MATS.tlB.emissive.setHex(nsGreen ? 0xff3322 : 0x33ff66); MATS.tlB.color.setHex(nsGreen ? 0x331111 : 0x113311);
}

/** A building's palette: the era's base, jittered per building so a street is never one colour. */
function palette(era, R, zone) {
    const glass = era.facade === 'glass';
    const base = shade(era.base, (R() - 0.5) * 0.16, (R() - 0.5) * 0.15, (R() - 0.5) * 0.04);
    const brickTones = [0x8b4a32, 0x9c5a3c, 0x7a3f2c, 0xa8704f, 0x6e3b2a, 0xb98a63];
    const body = era.facade === 'brick' && R() < 0.65 ? pick(R, brickTones) : base;
    return {
        facade: glass ? (shade(body, -0.05) | GLOSS) : body, facade2: shade(body, -0.07, -0.05),
        trim: era.facade === 'brick' ? pick(R, [0xd9c9a3, 0xe8dcc0, 0xcfc6b4, 0xbfae8a]) : shade(era.trim, (R() - 0.5) * 0.08),
        stone: 0xcfc6b4, roof: 0x4a4a4f, tar: 0x2f2f33, wood: 0x6b4423, green: 0x3f6b35, bark: 0x5a3d26, iron: 0x2b2b2e,
        door: pick(R, [0x3a2416, 0x1f3a2e, 0x5a1f1f, 0x2a2a3a]), awnA: pick(R, [0x9e2a2b, 0x1f5a3a, 0x24406e, 0x7a4a12]), awnB: 0xe8dcc0,
        spandrel: shade(era.trim, -0.1), lit: era.decade >= 1950 && zone !== 'R' ? 'litc' : 'lit',
    };
}

// ── BUILDINGS ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Adds one building to Merger G at lot centre (cx, cz), footprint w (world x) by d (world z), `floors` storeys, zone
 *  R/C/I/J, front facing `face` (0:+z 1:+x 2:-z 3:-x). opts.sides = windows on [front,right,back,left].
 *  Returns { height, signs:[], smoke:[], parts }. Signs are drawn by the city's sign batch (one atlas). */
export function addBuilding(G, era, cx, cz, w, d, floors, zone, face, seed, opts = {}) {
    const R = rng(seed), P = palette(era, R, zone), out = { height: 0, signs: [], smoke: [], parts: 0 };
    const y0 = opts.baseY ?? BASE_Y, sides = opts.sides || [1, 0, 1, 0], decay = !!opts.decay;
    const rotY = face * Math.PI / 2, cos = Math.cos(rotY), sin = Math.sin(rotY), before = G.count;
    const K = (k) => (typeof k === 'string' && k in P) ? P[k] : k;
    const at = (key, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
        G.add(K(key), geo, cx + x * cos + z * sin, y0 + y, cz - x * sin + z * cos, rx, ry + rotY, rz, sx, sy, sz);
    const W = face % 2 ? d : w, D = face % 2 ? w : d;
    if (zone === 'I') { addFactory(at, era, P, W, D, floors, R, out); out.parts = G.count - before; return out; }
    const fh = FLOOR, fam = era.facade;
    at('stone', roundedBox(W + 0.06, 0.3, D + 0.06, 1, 0.12), 0, 0.15, 0);                       // plinth
    const sections = [], nSet = Math.min(era.setbacks || 0, Math.floor(floors / 5));
    let fLeft = floors, sw = W, sd = D, yb = 0.3;
    for (let s = 0; s <= nSet && fLeft > 0; s++) {
        const f = s === nSet ? fLeft : Math.max(3, Math.round(fLeft * (0.55 + R() * 0.15)));
        sections.push({ y0: yb, f, w: sw, d: sd }); yb += f * fh; fLeft -= f; sw *= 0.8; sd *= 0.8;
    }
    let top = 0.3;
    sections.forEach((S, si) => {
        const h = S.f * fh, yc = S.y0 + h / 2;
        at(si % 2 && fam !== 'glass' ? 'facade2' : 'facade', roundedBox(S.w, h, S.d, 1, fam === 'glass' ? 0.035 : 0.05), 0, yc, 0);
        for (let side = 0; side < 4; side++) {
            const exposed = si > 0 || sides[side];
            const span = side % 2 ? S.d : S.w, off = (side % 2 ? S.w : S.d) / 2, ang = side * Math.PI / 2, sx = Math.sin(ang), sz = Math.cos(ang);
            const pt = (u, o) => [u * sz + sx * (off + o), -u * sx + sz * (off + o)];
            if (!exposed) {
                if (si === 0 && era.decade <= 1950 && R() < 0.25 && S.f >= 3) { const [px, pz] = pt(0, 0.012); out.signs.push({ kind: 'ghost', ...world(px, y0 + S.y0 + h * 0.6, pz, ang), w: span * 0.7, h: Math.min(h * 0.4, 2.2), seed: seed + side }); }
                continue;
            }
            const rich = side !== 2;   // street faces get the full kit; the alley face gets panes
            facadeSide(at, era, P, fam, S, si, span, pt, ang, h, yc, rich, R, decay);
        }
        if (fam === 'brick' || fam === 'deco') for (let f = 3; f < S.f; f += 3) at('trim', box(S.w + 0.1, 0.07, S.d + 0.1), 0, S.y0 + f * fh, 0);   // belt courses
        top = S.y0 + h;
        if (si < sections.length - 1) { at('trim', box(S.w + 0.08, 0.1, S.d + 0.08), 0, top + 0.05, 0); at('tar', box(S.w - 0.1, 0.04, S.d - 0.1), 0, top + 0.02, 0); }
    });
    const last = sections[sections.length - 1];
    crown(at, era, P, last, top, R, out);
    rooftop(at, era, P, last, top, floors, R);
    if (era.fireEscape && floors >= 3 && zone !== 'J') fireEscape(at, P, W, D, Math.min(floors, sections[0].f), fh);
    storefront(at, era, P, zone, W, D, floors, R, out, seed, rotY, cx, cz, y0, cos, sin);
    out.parts = G.count - before; return out;

    function world(lx, y, lz, ang) { return { x: cx + lx * cos + lz * sin, y, z: cz - lx * sin + lz * cos, ry: ang + rotY }; }
}

function facadeSide(at, era, P, fam, S, si, span, pt, ang, h, yc, rich, R, decay) {
    const fh = FLOOR, lit = P.lit, litP = decay ? 0.08 : 0.42;
    const pane = () => (R() < litP ? lit : 'win');
    if (fam === 'glass') {
        const bays = Math.max(2, Math.round(span / 0.72)), bw = span / bays;
        for (let f = si === 0 ? 1 : 0; f < S.f; f++) {
            const wy = S.y0 + f * fh + fh * 0.5;
            for (let b = 0; b < bays; b++) { const [px, pz] = pt((b + 0.5) * bw - span / 2, 0.012); at(pane(), box(bw * 0.9, fh * 0.74, 0.03), px, wy, pz, 0, ang); }
            if (rich) { const [sx, sz] = pt(0, 0.03); at('spandrel', box(span + 0.02, 0.1, 0.05), sx, S.y0 + f * fh + 0.02, sz, 0, ang); }
        }
        if (rich) for (let b = 0; b <= bays; b++) { const [px, pz] = pt(b * bw - span / 2, 0.04); at('trim', box(0.04, h, 0.06), px, yc, pz, 0, ang); }
        return;
    }
    if (fam === 'concrete') {   // brutalist egg-crate: deep fins, ledges, small recessed windows
        const bays = Math.max(2, Math.floor(span / 0.85)), bw = span / bays;
        for (let f = si === 0 ? 1 : 0; f < S.f; f++) {
            const wy = S.y0 + f * fh + fh * 0.52;
            for (let b = 0; b < bays; b++) { const [px, pz] = pt((b + 0.5) * bw - span / 2, 0.01); at(pane(), box(bw * 0.62, fh * 0.55, 0.03), px, wy, pz, 0, ang); }
            if (rich) { const [lx, lz] = pt(0, 0.12); at('facade', box(span + 0.06, 0.09, 0.26), lx, S.y0 + f * fh + 0.05, lz, 0, ang); }
        }
        if (rich) for (let b = 0; b <= bays; b++) { const [px, pz] = pt(b * bw - span / 2, 0.12); at('facade2', box(0.08, h, 0.26), px, yc, pz, 0, ang); }
        return;
    }
    if (fam === 'moderne') {    // ribbon windows + speed lines
        for (let f = si === 0 ? 1 : 0; f < S.f; f++) {
            const wy = S.y0 + f * fh + fh * 0.52, segs = Math.max(1, Math.round(span / 1.6)), sl = span * 0.86 / segs;
            for (let k = 0; k < segs; k++) { const [px, pz] = pt(-span * 0.43 + (k + 0.5) * sl, 0.01); at(pane(), box(sl * 0.96, fh * 0.42, 0.03), px, wy, pz, 0, ang); }
            if (rich) for (const dy of [-0.27, 0.27]) { const [px, pz] = pt(0, 0.03); at('trim', box(span * 0.9, 0.04, 0.05), px, wy + dy, pz, 0, ang); }
            if (rich) { const [ex, ez] = pt(0, 0.09); at('trim', box(span * 0.92, 0.04, 0.18), ex, wy + fh * 0.33, ez, 0, ang); }   // eyebrow ledge
            if (ang === 0) for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {   // glass-block stair tower on the street face
                const [gx, gz] = pt(span * 0.4 + (c - 1) * 0.11, 0.02); at(R() < 0.5 ? 'litc' : 'win', box(0.1, 0.12, 0.03), gx, wy - 0.08 + r * 0.16, gz, 0, ang);
            }
        }
        if (rich && ang === 0) { const [cx2, cz2] = pt(span * 0.4, 0.05); at('trim', box(0.42, h, 0.04), cx2, yc, cz2, 0, ang); }   // tower frame
        return;
    }
    // brick / deco: punched windows with the full kit
    const bays = Math.max(2, Math.floor(span / (fam === 'deco' ? 0.75 : 0.9))), bw = span / bays, early = era.decade <= 1940;
    for (let f = si === 0 ? 1 : 0; f < S.f; f++) {
        const wy = S.y0 + f * fh + fh * 0.55;
        for (let b = 0; b < bays; b++) {
            const u = (b + 0.5) * bw - span / 2, [px, pz] = pt(u, 0.012);
            at(pane(), box(Math.min(0.36, bw * 0.55), 0.5, 0.03), px, wy, pz, 0, ang);
            if (!rich) continue;
            if (fam === 'deco') { const [qx, qz] = pt(u, 0.02); at('spandrel', box(Math.min(0.36, bw * 0.55), 0.22, 0.04), qx, wy - 0.37, qz, 0, ang); continue; }
            const [sx, sz] = pt(u, 0.05);
            at('trim', box(0.46, 0.06, 0.1), sx, wy - 0.29, sz, 0, ang);                                         // sill
            if (era.arches && f % 2 === 0) at('trim', cyl(0.2, 0.2, 0.06, 8), sx, wy + 0.25, sz, Math.PI / 2, ang, 0, 1, 1, 0.5); // arched head
            else { at('trim', box(0.44, 0.08, 0.07), sx, wy + 0.29, sz, 0, ang); at('stone', box(0.08, 0.1, 0.08), sx, wy + 0.3, sz, 0, ang); }   // lintel + keystone
            if (early) { const [mx, mz] = pt(u, 0.025); at('iron', box(0.025, 0.5, 0.02), mx, wy, mz, 0, ang); at('iron', box(0.36, 0.025, 0.02), mx, wy + 0.05, mz, 0, ang); }   // muntins
        }
    }
    if (rich && fam === 'deco') for (let b = 0; b <= bays; b++) { const [px, pz] = pt(b * bw - span / 2, 0.05); at('trim', box(0.1, h + 0.15, 0.1), px, yc + 0.07, pz, 0, ang); }   // deco piers
    if (rich && era.pilasters && fam === 'brick') for (const u of [-span / 2 + 0.06, span / 2 - 0.06]) { const [px, pz] = pt(u, 0.04); at('trim', roundedBox(0.16, h, 0.12, 1, 0.25), px, yc, pz, 0, ang); }
}

function crown(at, era, P, last, top, R, out) {
    const r = era.roof;
    if (r === 'cornice') {
        at('trim', roundedBox(last.w + 0.42, 0.22, last.d + 0.42, 1, 0.3), 0, top + 0.12, 0);
        at('trim', box(last.w + 0.22, 0.08, last.d + 0.22), 0, top - 0.04, 0);
        const n = Math.floor((last.w + 0.3) / 0.22);
        for (let i = 0; i < n; i++) at('trim', box(0.07, 0.09, 0.09), -last.w / 2 + 0.05 + i * 0.22, top - 0.12, last.d / 2 + 0.13);   // dentils
        for (let i = 0; i < 2; i++) at('trim', roundedBox(0.12, 0.26, 0.2, 1, 0.3), (i ? 1 : -1) * (last.w / 2 - 0.1), top - 0.08, last.d / 2 + 0.12);   // brackets
        at('tar', box(last.w, 0.06, last.d), 0, top + 0.26, 0);
        out.height = top + 0.3;
    } else if (r === 'ziggurat') {
        let zw = last.w * 0.82, zd = last.d * 0.82, zy = top;
        for (let k = 0; k < 3; k++) { at(k % 2 ? 'trim' : 'facade', roundedBox(zw, 0.36, zd, 1, 0.2), 0, zy + 0.18, 0); zy += 0.36; zw *= 0.74; zd *= 0.74; }
        for (const s of [-1, 1]) at('trim', box(0.06, 1.3, 0.06), s * last.w * 0.32, top + 0.65, last.d * 0.34);
        for (const s of [-1, 1]) at('trim', box(0.06, 1.0, 0.06), s * last.w * 0.18, top + 0.5, last.d * 0.36);
        if (era.spire && R() < era.spire + 0.3) { at('brass', cone(Math.min(zw, zd) * 0.5, 2.2, 8), 0, zy + 1.1, 0); at('brass', sph(0.08, 8, 6), 0, zy + 2.25, 0); out.height = zy + 2.3; }
        else out.height = zy;
    } else if (r === 'angled') {
        at('facade', roundedBox(last.w, 0.9, last.d * 0.62, 1, 0.1), 0, top + 0.32, -last.d * 0.14, 0.38);
        at('trim', box(last.w + 0.04, 0.05, 0.06), 0, top + 0.6, last.d * 0.15, 0.38);
        if (R() < era.spire) { at('metal', cyl(0.035, 0.06, 2.6, 6), last.w * 0.25, top + 1.5, 0); at('neon', sph(0.07, 6, 4), last.w * 0.25, top + 2.85, 0); }
        out.height = top + 1;
    } else {
        for (const s of [-1, 1]) { at('trim', box(last.w + 0.06, 0.22, 0.12), 0, top + 0.11, s * (last.d / 2 - 0.03)); at('trim', box(0.12, 0.22, last.d + 0.06), s * (last.w / 2 - 0.03), top + 0.11, 0); }   // parapet ring
        at('tar', box(last.w - 0.1, 0.05, last.d - 0.1), 0, top + 0.03, 0);   // tar deck
        if (era.spire && R() < era.spire) { at('brass', cyl(0.06, 0.12, 2.6, 8), 0, top + 1.3, 0); at('brass', sph(0.12, 8, 6), 0, top + 2.65, 0); }
        out.height = top + 0.25;
    }
}

function rooftop(at, era, P, last, top, floors, R) {
    if (era.waterTower && floors >= 4 && R() < 0.5) {   // legs, cross-bracing, staved tank, iron hoops, conical cap, ladder
        const tx = (R() - 0.5) * last.w * 0.35, tz = (R() - 0.5) * last.d * 0.35, ty = top + 0.28;
        for (let l = 0; l < 4; l++) { const a = l * TAU / 4 + 0.785; at('wood', cyl(0.035, 0.035, 0.75, 5), tx + Math.cos(a) * 0.3, ty + 0.37, tz + Math.sin(a) * 0.3); }
        at('iron', box(0.62, 0.025, 0.025), tx, ty + 0.35, tz + 0.21, 0, 0, 0.6); at('iron', box(0.025, 0.025, 0.62), tx + 0.21, ty + 0.35, tz, 0.6);
        at('wood', cyl(0.42, 0.42, 0.78, 12), tx, ty + 1.13, tz);
        for (let k = 0; k < 3; k++) at('iron', torus(0.43, 0.018, 4, 16), tx, ty + 0.85 + k * 0.26, tz, Math.PI / 2);
        at('roof', cone(0.5, 0.42, 12), tx, ty + 1.72, tz); at('iron', sph(0.04, 6, 4), tx, ty + 1.95, tz);
        at('iron', box(0.12, 1.1, 0.02), tx + 0.43, ty + 0.95, tz, 0, 0, 0.05);
    }
    const n = 2 + Math.floor(R() * 4);
    for (let g = 0; g < n; g++) {
        const gx = (R() - 0.5) * last.w * 0.66, gz = (R() - 0.5) * last.d * 0.66, k = R();
        if (k < 0.3 && era.decade >= 1940) { at('iron', roundedBox(0.42, 0.26, 0.3, 1, 0.2), gx, top + 0.43, gz); at('metal', cyl(0.11, 0.11, 0.04, 10), gx, top + 0.58, gz); }
        else if (k < 0.55) { at('stone', box(0.2, 0.55, 0.2), gx, top + 0.57, gz); at('iron', box(0.26, 0.05, 0.26), gx, top + 0.86, gz); }
        else if (k < 0.75) { at('iron', cyl(0.05, 0.05, 0.35, 6), gx, top + 0.47, gz); at('iron', cone(0.09, 0.08, 6), gx, top + 0.68, gz); }
        else if (k < 0.88) at('roof', roundedBox(0.5, 0.35, 0.4, 1, 0.15), gx, top + 0.47, gz);
        else if (era.decade >= 1930) { at('iron', cyl(0.015, 0.015, 1.1, 4), gx, top + 0.85, gz); at('iron', box(0.5, 0.015, 0.015), gx, top + 1.2, gz); at('iron', box(0.35, 0.015, 0.015), gx, top + 1.05, gz); }
    }
}

function fireEscape(at, P, W, D, floors, fh) {
    const sz = D / 2 + 0.22, wx = -W * 0.22, ww = W * 0.38;
    for (let f = 1; f < floors; f++) {
        const fy = 0.3 + f * fh;
        at('iron', box(ww, 0.035, 0.42), wx, fy, sz);
        at('iron', box(ww, 0.025, 0.025), wx, fy + 0.32, sz + 0.2);
        at('iron', box(ww, 0.02, 0.02), wx, fy + 0.16, sz + 0.2);
        for (const e of [-1, 1]) at('iron', box(0.025, 0.32, 0.025), wx + e * ww / 2, fy + 0.16, sz + 0.2);
        at('iron', box(0.05, 0.05, 0.44), wx + (f % 2 ? 1 : -1) * ww * 0.25, fy + fh / 2, sz, 0, 0, (f % 2 ? 1 : -1) * 0.9);
        at('iron', box(0.035, 0.45, 0.035), wx - ww / 2, fy - 0.2, sz - 0.18);
    }
    at('iron', box(0.04, 0.8, 0.12), wx + ww / 2 - 0.05, 0.3 + fh * 0.6, sz);
}

function storefront(at, era, P, zone, W, D, floors, R, out, seed, rotY, cx, cz, y0, cos, sin) {
    const fz = D / 2 + 0.012;
    const world = (lx, y, lz, extra = 0) => ({ x: cx + lx * cos + lz * sin, y: y0 + y, z: cz - lx * sin + lz * cos, ry: rotY + extra });
    at('door', box(0.4, 0.66, 0.04), 0, 0.63, fz);
    at('trim', box(0.52, 0.08, 0.08), 0, 1.0, fz + 0.02);
    at('brass', sph(0.03, 6, 4), 0.13, 0.64, fz + 0.03);
    if (zone === 'R') {   // stoop with railings, window boxes with flowers, a lamp by the door
        at('stone', box(0.66, 0.12, 0.34), 0, 0.36, fz + 0.17); at('stone', box(0.66, 0.12, 0.2), 0, 0.24, fz + 0.36);
        for (const s of [-1, 1]) { at('iron', box(0.02, 0.36, 0.02), s * 0.32, 0.55, fz + 0.3); at('iron', box(0.02, 0.02, 0.42), s * 0.32, 0.72, fz + 0.2, -0.45); }
        for (const s of [-1, 1]) at(R() < 0.5 ? 'lit' : 'win', box(W * 0.26, 0.5, 0.03), s * W * 0.3, 0.68, fz);
        for (let f = 1; f < Math.min(3, floors); f++) { const u = (R() - 0.5) * W * 0.5; at('wood', box(0.4, 0.08, 0.1), u, 0.3 + f * FLOOR + 0.22, fz + 0.06); at(pick(R, [0xd2384b, 0xf2c14e, 0xe86fb0, 0xf5f5f5]), sph(0.06, 5, 4), u, 0.3 + f * FLOOR + 0.29, fz + 0.06, 0, 0, 0, 3, 0.8, 1); }
        at('bulb', sph(0.05, 6, 4), 0.32, 1.02, fz + 0.06);
        return;
    }
    for (const s of [-1, 1]) { at('shop', box(W * 0.32, 0.5, 0.03), s * W * 0.28, 0.72, fz); at('trim', box(W * 0.34, 0.16, 0.06), s * W * 0.28, 0.4, fz + 0.01); at('trim', box(W * 0.34, 0.04, 0.05), s * W * 0.28, 0.99, fz + 0.01); }
    if (zone === 'C') {
        const aw = W * 0.88, n = 8;
        for (let k = 0; k < n; k++) at(k % 2 ? 'awnA' : 'awnB', box(aw / n, 0.03, 0.6), -aw / 2 + aw / (n * 2) + k * aw / n, 1.13, fz + 0.27, -0.38);
        at('awnA', box(aw, 0.12, 0.02), 0, 1.0, fz + 0.55);
        at('iron', box(aw, 0.025, 0.025), 0, 1.04, fz + 0.54); for (const s of [-1, 1]) at('iron', box(0.025, 0.025, 0.55), s * aw / 2, 1.13, fz + 0.27, -0.38);
        out.signs.push({ kind: 'shop', ...world(0, 1.42, fz + 0.03), w: W * 0.72, h: 0.28, seed });
        if (R() < 0.5) { at('wood', box(0.5, 0.4, 0.3), W * 0.3, 0.45, fz + 0.5); at(pick(R, [0xe0a030, 0xc0392b, 0x6ab04c]), sph(0.07, 6, 4), W * 0.3, 0.7, fz + 0.5, 0, 0, 0, 3, 1, 2); }
        return;
    }
    // J — the club: marquee canopy with two rows of chaser bulbs, neon tubes, a vertical blade sign, the velvet rope
    const mw = W * 0.92;
    at('trim', roundedBox(mw, 0.34, 0.95, 1, 0.2), 0, 1.26, fz + 0.44);
    at('facade2', box(mw * 0.98, 0.04, 0.93), 0, 1.08, fz + 0.44);
    for (let b = 0; b < 16; b++) { const u = (b + 0.5) / 16 * mw - mw / 2; at('bulb', sph(0.032, 6, 4), u, 1.1, fz + 0.92); at('bulb', sph(0.032, 6, 4), u, 1.43, fz + 0.92); }
    for (const s of [-1, 1]) { at('bulb', sph(0.032, 6, 4), s * mw / 2, 1.26, fz + 0.44); at('neon', box(0.04, 0.04, 0.8), s * mw * 0.46, 1.62, fz + 0.42); at('iron', box(0.04, 0.95, 0.04), s * (mw / 2 - 0.06), 0.75, fz + 0.86); }
    out.signs.push({ kind: 'marquee', ...world(0, 1.26, fz + 0.925), w: mw * 0.9, h: 0.27, seed });
    const bh = Math.min(1.9, floors * FLOOR * 0.55);
    out.signs.push({ kind: 'blade', ...world(W / 2 - 0.2, 1.7 + bh / 2, fz + 0.32, Math.PI / 2), w: 0.62, h: bh, seed });
    at('iron', box(0.05, bh + 0.2, 0.05), W / 2 - 0.2, 1.7 + bh / 2, fz + 0.02);
    for (const s of [-1, 1]) { at('brass', cyl(0.03, 0.04, 0.42, 8), s * 0.42, 0.51, fz + 0.75); at('brass', sph(0.045, 8, 6), s * 0.42, 0.74, fz + 0.75); }
    at(0x9e1b32, torus(0.42, 0.018, 4, 12, Math.PI), 0, 0.68, fz + 0.75, Math.PI, 0, 0, 1, 0.35, 1);
}

function addFactory(at, era, P, W, D, floors, R, out) {
    const h = Math.max(2, Math.min(floors, 5)) * FLOOR * 1.25 + 0.3;
    at('facade2', roundedBox(W, h, D, 1, 0.04), 0, h / 2, 0);
    at('stone', box(W + 0.08, 0.28, D + 0.08), 0, 0.14, 0);
    const teeth = Math.max(2, Math.floor(D / 1.1)), tw = D / teeth;
    for (let t = 0; t < teeth; t++) {   // sawtooth roof: north-light teeth with glazing
        const z = -D / 2 + (t + 0.5) * tw;
        at('roof', box(W, 0.05, tw * 1.08), 0, h + 0.27, z - tw * 0.05, -0.5);
        at('win', box(W * 0.94, 0.44, 0.03), 0, h + 0.24, z + tw * 0.42, 0.12);
        at('iron', box(W, 0.04, 0.05), 0, h + 0.48, z + tw * 0.38);
    }
    const bays = Math.max(2, Math.floor(W / 0.8)), bw = W / bays;
    for (let b = 0; b < bays; b++) {   // tall multi-light factory windows with brick piers between
        const u = -W / 2 + (b + 0.5) * bw;
        at(R() < 0.3 ? 'lit' : 'win', box(bw * 0.6, h * 0.5, 0.03), u, h * 0.56, D / 2 + 0.01);
        for (let k = 1; k < 4; k++) at('iron', box(bw * 0.6, 0.02, 0.02), u, h * 0.31 + k * h * 0.125, D / 2 + 0.03);
        at('trim', roundedBox(bw * 0.7, 0.08, 0.1, 1, 0.3), u, h * 0.83, D / 2 + 0.03);
        at('facade', box(0.1, h * 0.92, 0.08), u - bw / 2, h * 0.47, D / 2 + 0.03);
    }
    at('iron', box(W * 0.34, h * 0.42, 0.05), -W * 0.22, h * 0.21 + 0.15, D / 2 + 0.02);
    for (let k = 0; k < 5; k++) at('metal', box(W * 0.34, 0.02, 0.06), -W * 0.22, 0.25 + k * h * 0.085, D / 2 + 0.04);
    at('stone', box(W * 0.4, 0.2, 0.6), -W * 0.22, 0.1, D / 2 + 0.3);
    for (let k = 0; k < 3; k++) at(pick(R, [0x8b5a2b, 0x6b4423, 0x7f6a4f]), box(0.24, 0.24, 0.24), W * 0.25 + (k - 1) * 0.28, 0.42, D / 2 + 0.35);
    at('iron', cyl(0.14, 0.14, 0.36, 10), W * 0.42, 0.48, D / 2 + 0.3);
    const stacks = 1 + Math.floor(R() * 2);
    for (let s = 0; s < stacks; s++) {
        const sx = W * (0.25 - s * 0.45), sz = -D * 0.22, sh = h + 2.8 + R() * 1.2;
        at('facade', cyl(0.2, 0.3, sh, 12), sx, sh / 2, sz);
        for (let k = 0; k < 4; k++) at('iron', torus(0.235 - k * 0.012, 0.028, 4, 14), sx, h + 0.3 + k * 0.75, sz, Math.PI / 2);
        at('iron', torus(0.2, 0.04, 4, 14), sx, sh, sz, Math.PI / 2);
        for (let k = 0; k < 6; k++) at('iron', box(0.03, 0.02, 0.1), sx + 0.22, h + 0.2 + k * 0.35, sz);
        out.smoke.push({ lx: sx, ly: sh + 0.1, lz: sz });
    }
    at('iron', cyl(0.5, 0.5, 1.2, 14), W * 0.3, h + 0.9, D * 0.15); at('iron', hemi(0.5, 14, 5), W * 0.3, h + 1.5, D * 0.15);
    out.height = h + 0.5;
}

/** Construction: scaffold cage around the rising frame, plank decks, cross-braces, a hoist; a tower crane for tall targets. */
export function addConstruction(G, cx, cz, w, d, targetFloors, progress, seed) {
    const R = rng(seed), y0 = BASE_Y, built = Math.max(1, Math.round(targetFloors * progress)), h = built * FLOOR + 0.3;
    G.add(0x8a8278, roundedBox(w * 0.9, h, d * 0.9, 1, 0.04), cx, y0 + h / 2, cz);
    for (let f = 1; f <= built; f++) G.add(0x6f6a62, box(w * 0.92, 0.06, d * 0.92), cx, y0 + 0.3 + f * FLOOR, cz);
    const sw = w + 0.5, sd = d + 0.5, sh = h + 0.6, nx = Math.max(2, Math.round(sw / 0.9)), nz = Math.max(2, Math.round(sd / 0.9));
    const pole = 0x9a9a9a, plank = 0x8b6b3e;
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) G.add(pole, box(0.04, sh, 0.04), cx - sw / 2 + i * sw / nx, y0 + sh / 2, cz + s * sd / 2);
    for (let i = 0; i <= nz; i++) for (const s of [-1, 1]) G.add(pole, box(0.04, sh, 0.04), cx + s * sw / 2, y0 + sh / 2, cz - sd / 2 + i * sd / nz);
    for (let f = 1; f * FLOOR < sh; f++) {
        const yy = y0 + f * FLOOR;
        for (const s of [-1, 1]) { G.add(pole, box(sw, 0.035, 0.035), cx, yy, cz + s * sd / 2); G.add(pole, box(0.035, 0.035, sd), cx + s * sw / 2, yy, cz);
            G.add(plank, box(sw, 0.03, 0.22), cx, yy - 0.02, cz + s * (sd / 2 - 0.12)); }
        if (f % 2) for (const s of [-1, 1]) G.add(pole, box(0.03, 0.03, FLOOR * 1.38), cx + s * sw / 2, yy + FLOOR / 2, cz, 0.78);
    }
    G.add('metal', box(0.4, 0.5, 0.4), cx + sw / 2 + 0.25, y0 + 0.25 + (sh - 0.6) * ((progress * 7) % 1), cz);   // hoist cage
    if (targetFloors >= 6) towerCrane(G, cx - sw / 2 - 0.8, cz - sd / 2 - 0.8, Math.max(sh + 3, targetFloors * FLOOR + 3), R);
    for (const s of [-1, 1]) G.add(0xd9c9a3, box(w + 1.0, 0.5, 0.04), cx, y0 + 0.25, cz + s * (d / 2 + 0.55));   // site hoarding
}

/** Tower crane: lattice mast (four chords + zig-zag lacing), slewing cab, jib + counter-jib, counterweights, hook. */
export function towerCrane(G, x, z, H, R) {
    const y0 = BASE_Y, yel = 0xf2b51f, m = 0.5;
    G.add(0x777777, box(1.2, 0.3, 1.2), x, y0 + 0.15, z);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) G.add(yel, box(0.05, H, 0.05), x + a * m / 2, y0 + H / 2, z + b * m / 2);
    const steps = Math.floor(H / 0.6);
    for (let i = 0; i < steps; i++) {
        const yy = y0 + 0.3 + i * 0.6, s = i % 2 ? 1 : -1;
        G.add(yel, box(m, 0.03, 0.03), x, yy, z - m / 2); G.add(yel, box(m, 0.03, 0.03), x, yy, z + m / 2);
        G.add(yel, box(0.03, 0.03, m), x - m / 2, yy, z); G.add(yel, box(0.03, 0.03, m), x + m / 2, yy, z);
        G.add(yel, box(0.025, 0.025, 0.78), x - m / 2, yy + 0.3, z, s * 0.86); G.add(yel, box(0.025, 0.025, 0.78), x + m / 2, yy + 0.3, z, -s * 0.86);
    }
    const ty = y0 + H, ang = (R ? R() : 0.5) * TAU, ca = Math.cos(ang), sa = Math.sin(ang);
    const along = (u, y, v, key, geo, rx = 0) => G.add(key, geo, x + u * ca - v * sa, y, z + u * sa + v * ca, rx, -ang);
    G.add(yel, roundedBox(0.8, 0.5, 0.8, 1, 0.15), x, ty + 0.25, z);
    G.add('win', box(0.5, 0.3, 0.02), x + ca * 0.41, ty + 0.3, z + sa * 0.41, 0, -ang + Math.PI / 2);
    G.add(yel, cone(0.3, 1.6, 4), x, ty + 1.3, z, 0, Math.PI / 4);
    const L = 9, CL = 3.2;
    for (let u = 0; u < L; u += 0.5) { along(u + 0.25, ty + 0.55, -0.18, yel, box(0.5, 0.04, 0.04)); along(u + 0.25, ty + 0.55, 0.18, yel, box(0.5, 0.04, 0.04)); along(u + 0.25, ty + 0.85, 0, yel, box(0.5, 0.04, 0.04)); along(u + 0.25, ty + 0.7, 0, yel, box(0.03, 0.03, 0.5), 0.9); }
    for (let u = 0; u < CL; u += 0.5) { along(-u - 0.25, ty + 0.55, -0.18, yel, box(0.5, 0.04, 0.04)); along(-u - 0.25, ty + 0.55, 0.18, yel, box(0.5, 0.04, 0.04)); }
    for (let k = 0; k < 3; k++) along(-CL + 0.4 + k * 0.42, ty + 0.35, 0, 0x777777, box(0.38, 0.5, 0.5));
    along(L * 0.7, ty - 1.7, 0, 'metal', box(0.012, 4.4, 0.012));
    along(L * 0.7, ty - 3.9, 0, yel, box(0.22, 0.18, 0.12));
    along(L * 0.7, ty - 4.1, 0, 'metal', torus(0.07, 0.02, 4, 10, Math.PI), Math.PI);
}

/** A vacant lot: packed earth, weeds, crates and a drum, and the FOR SALE board (a sign in the batch). */
export function addVacant(G, cx, cz, w, d, seed, signs, face) {
    const R = rng(seed);
    G.add(0x7a6a52, box(w * 0.96, 0.04, d * 0.96), cx, BASE_Y + 0.02, cz);
    for (let i = 0; i < 6; i++) G.add(0x5f7a3a, cone(0.08 + R() * 0.06, 0.25 + R() * 0.2, 5), cx + (R() - 0.5) * w * 0.8, BASE_Y + 0.15, cz + (R() - 0.5) * d * 0.8);
    if (R() < 0.6) { const bx = cx + (R() - 0.5) * w * 0.5, bz = cz + (R() - 0.5) * d * 0.5; G.add(0x8b5a2b, box(0.3, 0.3, 0.3), bx, BASE_Y + 0.17, bz, 0, R()); G.add(0x8b5a2b, box(0.25, 0.25, 0.25), bx + 0.1, BASE_Y + 0.44, bz, 0, R()); }
    if (R() < 0.5) G.add(0x5a5a5f, cyl(0.13, 0.13, 0.38, 10), cx + (R() - 0.5) * w * 0.6, BASE_Y + 0.2, cz + (R() - 0.5) * d * 0.6);
    const ang = face * Math.PI / 2, fx = Math.sin(ang), fz = Math.cos(ang), px = cx + fx * d * 0.32, pz = cz + fz * d * 0.32;
    for (const s of [-1, 1]) G.add(0x6b4423, box(0.05, 0.9, 0.05), px + Math.cos(ang) * s * 0.4, BASE_Y + 0.45, pz - Math.sin(ang) * s * 0.4);
    signs.push({ kind: 'sale', x: px + fx * 0.03, y: BASE_Y + 0.75, z: pz + fz * 0.03, ry: ang, w: 0.95, h: 0.45, seed });
}

// ── LANDMARKS ────────────────────────────────────────────────────────────────────────────────────────────────────────
const COLUMN = () => lathe([[0.0, 0], [0.2, 0], [0.2, 0.08], [0.15, 0.12], [0.13, 0.2], [0.12, 1.9], [0.15, 1.98], [0.2, 2.04], [0.2, 2.12], [0, 2.12]], 12, 'column');
/** City Hall (Beaux-Arts): stepped podium, colonnade, pediment, wings, drum with clock faces, ribbed dome, lantern, flag. */
export function addCityHall(G, cx, cz, size, signs) {
    const y0 = BASE_Y, stone = 0xe3dccb, stone2 = 0xcfc6b4, roof = 0x5e7f73;
    for (let k = 0; k < 4; k++) G.add(stone2, box(size * 0.9 - k * 0.5, 0.15, size * 0.7 - k * 0.5), cx, y0 + 0.075 + k * 0.15, cz + 0.6);
    const by = y0 + 0.6, bw = size * 0.78, bd = size * 0.48, bh = 3.6;
    G.add(stone, roundedBox(bw, bh, bd, 1, 0.04), cx, by + bh / 2, cz);
    for (const s of [-1, 1]) G.add(stone, roundedBox(bw * 0.26, bh + 0.6, bd * 1.12, 1, 0.05), cx + s * bw * 0.4, by + (bh + 0.6) / 2, cz);
    for (let i = 0; i < 8; i++) G.addM(stone, COLUMN(), new THREE.Matrix4().makeTranslation(cx - 2.45 + i * 0.7, by, cz + bd / 2 + 0.55));
    G.add(stone, box(5.6, 0.32, 1.2), cx, by + 2.3, cz + bd / 2 + 0.5);
    G.add(stone, cyl(0.85, 0.85, 5.7, 3), cx, by + 2.82, cz + bd / 2 + 0.5, 0, 0, Math.PI / 2, 1, 0.42, 1);
    for (let f = 0; f < 2; f++) for (let i = 0; i < 12; i++) {
        const x = cx - bw / 2 + 0.5 + i * (bw - 1) / 11; if (Math.abs(x - cx) < 2.9) continue;
        G.add('lit', box(0.36, 0.7, 0.03), x, by + 0.9 + f * 1.5, cz + bd / 2 + 0.01); G.add(stone2, box(0.48, 0.08, 0.1), x, by + 0.5 + f * 1.5, cz + bd / 2 + 0.04);
        G.add(stone2, cyl(0.24, 0.24, 0.06, 8), x, by + 1.25 + f * 1.5, cz + bd / 2 + 0.03, Math.PI / 2, 0, 0, 1, 1, 0.5);
    }
    G.add(stone2, box(bw + 0.3, 0.25, bd + 0.3), cx, by + bh + 0.12, cz);
    for (let i = 0; i < 26; i++) G.add(stone, cyl(0.06, 0.06, 0.32, 6), cx - bw / 2 + 0.2 + i * (bw - 0.4) / 25, by + bh + 0.42, cz + bd / 2 + 0.08);
    const dy = by + bh + 0.25;
    G.add(stone, cyl(2.0, 2.1, 1.8, 20), cx, dy + 0.9, cz);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; G.add(stone2, cyl(0.1, 0.1, 1.8, 6), cx + Math.cos(a) * 2.08, dy + 0.9, cz + Math.sin(a) * 2.08); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; G.add('clock', cyl(0.42, 0.42, 0.05, 16), cx + Math.sin(a) * 2.1, dy + 1.1, cz + Math.cos(a) * 2.1, Math.PI / 2, a); G.add('brass', torus(0.43, 0.035, 4, 16), cx + Math.sin(a) * 2.13, dy + 1.1, cz + Math.cos(a) * 2.13, 0, a); }
    G.add(stone2, cyl(2.15, 2.15, 0.2, 20), cx, dy + 1.9, cz);
    G.add(roof | GLOSS, hemi(2.0, 20, 8), cx, dy + 2.0, cz);
    for (let i = 0; i < 12; i++) G.add(stone2, torus(2.0, 0.045, 4, 16, Math.PI / 2), cx, dy + 2.0, cz, 0, i / 12 * TAU, Math.PI / 2);
    G.add(stone, cyl(0.42, 0.45, 0.8, 12), cx, dy + 4.3, cz); G.add(roof | GLOSS, hemi(0.48, 12, 5), cx, dy + 4.7, cz);
    G.add('brass', cyl(0.03, 0.03, 2.2, 6), cx, dy + 6.1, cz); G.add('brass', sph(0.08, 8, 6), cx, dy + 7.2, cz);
    G.add(0xc0392b, box(0.9, 0.5, 0.02), cx + 0.47, dy + 6.85, cz);
    signs.push({ kind: 'civic', text: 'CITY HALL', x: cx, y: by + 2.3, z: cz + bd / 2 + 1.11, ry: 0, w: 3.6, h: 0.28, seed: 1 });
    for (const s of [-1, 1]) { G.add(stone2, box(0.8, 0.5, 0.8), cx + s * 3.6, y0 + 0.25, cz + size * 0.36); G.add(0x3f6b35, sph(0.42, 8, 6), cx + s * 3.6, y0 + 0.7, cz + size * 0.36); }
    return { height: dy + 7.3, w: bw + 1, d: bd + 2.4 };
}

/** Union Station: barrel-vaulted hall with a great arched window, a clock tower, a colonnaded entrance, platform canopy. */
export function addStation(G, cx, cz, size, signs) {
    const y0 = BASE_Y, stone = 0xd8cdb5, stone2 = 0xbfb49a, roof = 0x4f6d7a;
    const hw = size * 0.66, hd = size * 0.62, hh = 3.4;
    G.add(stone, roundedBox(hw, hh, hd, 1, 0.04), cx, y0 + hh / 2, cz);
    G.add(roof | GLOSS, cyl(hw / 2, hw / 2, hd + 0.2, 20), cx, y0 + hh, cz, Math.PI / 2, 0, 0, 1, 1, 0.55);
    const fz = cz + hd / 2 + 0.11;
    G.add('lit', cyl(2.2, 2.2, 0.03, 20), cx, y0 + hh - 0.2, fz - 0.05, Math.PI / 2);
    G.add(stone2, torus(2.25, 0.12, 5, 20, Math.PI), cx, y0 + hh - 0.2, fz);
    for (let i = -3; i <= 3; i++) G.add(stone2, box(0.06, 2.1, 0.06), cx + i * 0.6, y0 + hh + 0.6, fz);
    G.add(stone2, box(4.6, 0.08, 0.08), cx, y0 + hh + 0.6, fz);
    G.add(stone, box(hw + 0.3, 0.3, hd + 0.3), cx, y0 + hh - 0.15, cz);
    for (let i = 0; i < 6; i++) G.addM(stone, COLUMN(), new THREE.Matrix4().makeTranslation(cx - 2.5 + i * 1.0, y0, fz + 0.5));
    G.add(stone, box(5.6, 0.35, 1.0), cx, y0 + 2.3, fz + 0.5);
    signs.push({ kind: 'civic', text: 'UNION STATION', x: cx, y: y0 + 2.3, z: fz + 1.01, ry: 0, w: 4.2, h: 0.3, seed: 2 });
    const tx = cx + hw / 2 + 1.1, tz = cz + hd / 2 - 1.2, th = 10;
    G.add(stone, roundedBox(1.6, th, 1.6, 1, 0.06), tx, y0 + th / 2, tz);
    for (let k = 1; k < 5; k++) G.add(stone2, box(1.72, 0.08, 1.72), tx, y0 + k * 2, tz);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; G.add('clock', cyl(0.55, 0.55, 0.05, 16), tx + Math.sin(a) * 0.82, y0 + th - 1.0, tz + Math.cos(a) * 0.82, Math.PI / 2, a); G.add('brass', torus(0.56, 0.04, 4, 16), tx + Math.sin(a) * 0.85, y0 + th - 1.0, tz + Math.cos(a) * 0.85, 0, a); }
    G.add(stone2, box(1.9, 0.2, 1.9), tx, y0 + th + 0.1, tz);
    G.add(roof | GLOSS, cone(1.15, 2.4, 4), tx, y0 + th + 1.4, tz, 0, Math.PI / 4);
    G.add('brass', cyl(0.025, 0.025, 1.0, 6), tx, y0 + th + 3.0, tz);
    G.add(0x5a5a5f, box(hw, 0.08, 2.2), cx, y0 + 2.1, cz - hd / 2 - 1.1);
    for (let i = 0; i < 6; i++) G.add(0x2b2b2e, cyl(0.05, 0.05, 2.0, 6), cx - hw / 2 + 0.6 + i * (hw - 1.2) / 5, y0 + 1.05, cz - hd / 2 - 1.9);
    return { height: y0 + th + 3.5, w: hw + 3, d: hd + 2.5 };
}

/** The park: lawn, cross paths, fountain, bandstand (octagonal, columns, rail, roof). The band itself is life.js's. */
export function addPark(G, cx, cz, size, R) {
    const y0 = BASE_Y, s = size * 0.98;
    G.add(0x4f8a3c, box(s, 0.06, s), cx, y0 + 0.03, cz);
    G.add(0xcdbf9f, box(s, 0.07, 1.2), cx, y0 + 0.04, cz); G.add(0xcdbf9f, box(1.2, 0.07, s), cx, y0 + 0.04, cz);
    G.add(0xcdbf9f, cyl(3.2, 3.2, 0.075, 24), cx, y0 + 0.04, cz);
    G.add(0xbfb49a, cyl(1.5, 1.6, 0.4, 20), cx, y0 + 0.2, cz); G.add('water', cyl(1.38, 1.38, 0.05, 20), cx, y0 + 0.37, cz);
    G.add(0xbfb49a, lathe([[0, 0], [0.25, 0], [0.18, 0.3], [0.12, 0.9], [0.6, 1.1], [0.62, 1.2], [0, 1.2]], 14, 'fountain'), cx, y0 + 0.4, cz);
    G.add('water', cyl(0.55, 0.55, 0.04, 14), cx, y0 + 1.58, cz);
    const bx = cx + s * 0.25, bz = cz - s * 0.25, r = 2.1;
    G.add(0xe8dcc0, cyl(r, r + 0.1, 0.6, 8), bx, y0 + 0.3, bz);
    for (let i = 0; i < 3; i++) G.add(0xd9c9a3, box(1.0, 0.15, 0.3), bx, y0 + 0.075 + i * 0.15, bz + r + 0.45 - i * 0.3);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; G.add(0xf5f5f5, cyl(0.07, 0.08, 2.2, 8), bx + Math.cos(a) * (r - 0.15), y0 + 1.7, bz + Math.sin(a) * (r - 0.15)); }
    for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU; if (i === 2) continue;   // the gap faces the steps
        G.add(0xf5f5f5, box(1.55, 0.05, 0.05), bx + Math.cos(a) * (r - 0.2), y0 + 1.1, bz + Math.sin(a) * (r - 0.2), 0, -a + Math.PI / 2);
        for (let k = -2; k <= 2; k++) G.add(0xf5f5f5, box(0.03, 0.45, 0.03), bx + Math.cos(a) * (r - 0.2) - Math.sin(a) * k * 0.3, y0 + 0.85, bz + Math.sin(a) * (r - 0.2) + Math.cos(a) * k * 0.3);
    }
    G.add(0x9e2a2b, cyl(0.2, r + 0.35, 1.0, 8), bx, y0 + 3.3, bz); G.add(0xf5f5f5, cyl(r + 0.36, r + 0.36, 0.12, 8), bx, y0 + 2.8, bz);
    G.add(0xf5f5f5, sph(0.18, 8, 6), bx, y0 + 3.9, bz); G.add('brass', cyl(0.02, 0.02, 0.6, 5), bx, y0 + 4.2, bz);
    for (let i = 0; i < 14; i++) {
        const a = R() * TAU, rr = 3.8 + R() * (s * 0.42 - 3.8), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        if (Math.abs(x - cx) < 0.9 || Math.abs(z - cz) < 0.9 || Math.hypot(x - bx, z - bz) < r + 0.8) continue; addTree(G, x, z, R);
    }
    for (const [dx, dz, ry] of [[1.6, 2.6, 0], [-1.6, 2.6, 0], [2.6, -1.6, Math.PI / 2], [-2.6, 1.6, Math.PI / 2]]) addBench(G, cx + dx, cz + dz, ry);
    for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4; G.add(0x6b4423, cyl(0.7, 0.75, 0.18, 12), cx + Math.cos(a) * 4.2, y0 + 0.1, cz + Math.sin(a) * 4.2);
        for (let k = 0; k < 6; k++) G.add(pick(R, [0xd2384b, 0xf2c14e, 0xe86fb0, 0xf5f5f5, 0x8e44ad]), sph(0.12, 5, 4), cx + Math.cos(a) * 4.2 + Math.cos(k) * 0.4, y0 + 0.26, cz + Math.sin(a) * 4.2 + Math.sin(k) * 0.4);
    }
    return { bandstand: { x: bx, y: y0 + 0.6, z: bz, r } };
}

// ── STREET FURNITURE ────────────────────────────────────────────────────────────────────────────────────────────────
/** Era street lamp. Kinds: gas (cast-iron post, lantern cage), twin (globes), deco, cobra (mid-century), led. */
export function addLamp(G, era, x, z, ry = 0) {
    const k = era.lamp, y0 = BASE_Y, iron = 0x26262a;
    if (k === 'gas' || k === 'twin') {
        G.add(iron, lathe([[0, 0], [0.18, 0], [0.18, 0.08], [0.12, 0.2], [0.09, 0.4], [0.06, 0.5], [0, 0.5]], 10, 'lampbase'), x, y0, z);
        G.add(iron, cyl(0.045, 0.06, 2.5, 8), x, y0 + 1.7, z);
        G.add(iron, torus(0.07, 0.018, 4, 10), x, y0 + 1.1, z, Math.PI / 2); G.add(iron, torus(0.06, 0.015, 4, 10), x, y0 + 2.6, z, Math.PI / 2);
        G.add(iron, box(0.36, 0.025, 0.025), x, y0 + 2.75, z, 0, ry);
        if (k === 'gas') {
            G.add(iron, cyl(0.17, 0.11, 0.07, 6), x, y0 + 2.96, z); G.add('bulb', cyl(0.13, 0.09, 0.34, 6), x, y0 + 3.17, z);
            for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; G.add(iron, box(0.015, 0.36, 0.015), x + Math.cos(a) * 0.12, y0 + 3.17, z + Math.sin(a) * 0.12); }
            G.add(iron, cone(0.21, 0.22, 6), x, y0 + 3.45, z); G.add(iron, sph(0.04, 6, 4), x, y0 + 3.6, z);
        } else {
            G.add(iron, torus(0.45, 0.025, 4, 12, Math.PI), x, y0 + 2.86, z, 0, ry);
            for (const s of [-1, 1]) { const ox = Math.cos(ry) * s * 0.45, oz = -Math.sin(ry) * s * 0.45;
                G.add('bulb', sph(0.16, 10, 8), x + ox, y0 + 2.98, z + oz); G.add(iron, cyl(0.05, 0.08, 0.08, 8), x + ox, y0 + 2.82, z + oz); G.add(iron, sph(0.03, 6, 4), x + ox, y0 + 3.16, z + oz); }
        }
    } else if (k === 'deco') {
        G.add(0x3a3a40, roundedBox(0.28, 0.42, 0.28, 1, 0.2), x, y0 + 0.21, z);
        G.add(0x3a3a40, cyl(0.055, 0.07, 3.0, 8), x, y0 + 1.9, z);
        for (let r = 0; r < 3; r++) G.add('brass', cyl(0.1 - r * 0.02, 0.1 - r * 0.02, 0.05, 8), x, y0 + 1.2 + r * 0.7, z);
        G.add('bulb', cyl(0.15, 0.1, 0.48, 8), x, y0 + 3.6, z); G.add('brass', cone(0.18, 0.22, 8), x, y0 + 3.95, z);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; G.add('brass', box(0.02, 0.48, 0.02), x + Math.cos(a) * 0.14, y0 + 3.6, z + Math.sin(a) * 0.14); }
    } else {
        G.add(0x5a5a5f, cyl(0.2, 0.24, 0.12, 10), x, y0 + 0.06, z);                                            // base flange
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; G.add(0x3a3a3f, cyl(0.025, 0.025, 0.05, 6), x + Math.cos(a) * 0.17, y0 + 0.14, z + Math.sin(a) * 0.17); }   // anchor bolts
        G.add(0x5a5a5f, box(0.09, 0.28, 0.02), x + Math.sin(ry + Math.PI) * 0.1, y0 + 0.6, z + Math.cos(ry + Math.PI) * 0.1, 0, ry);   // access hatch
        G.add(0x5a5a5f, cyl(0.12, 0.12, 0.1, 8), x, y0 + 0.9, z);                                              // collar
        G.add(0x5a5a5f, box(0.03, 0.03, 0.55), x + Math.sin(ry) * 0.3, y0 + 3.95, z + Math.cos(ry) * 0.3, -0.6, ry);   // arm brace
        G.add(k === 'led' ? 0x2b2b2e : 0x8a8a8f, cyl(0.04, 0.04, 0.05, 8), x + Math.sin(ry) * 1.2, y0 + 4.44, z + Math.cos(ry) * 1.2);   // photocell
        G.add(0x1f5a3a, box(0.75, 0.14, 0.02), x, y0 + 2.9, z, 0, ry); G.add(0x1f5a3a, box(0.75, 0.14, 0.02), x, y0 + 3.06, z, 0, ry + Math.PI / 2);   // street-name blades
        G.add(0x6d6d72, cyl(0.07, 0.11, 4.3, 8), x, y0 + 2.15, z);
        G.add(0x6d6d72, cyl(0.04, 0.05, 1.2, 6), x + Math.sin(ry) * 0.5, y0 + 4.25, z + Math.cos(ry) * 0.5, Math.PI / 2 - 0.15, ry);
        G.add(k === 'led' ? 0xb0b0b5 : 0x6d6d72, roundedBox(0.28, 0.12, 0.6, 1, 0.4), x + Math.sin(ry) * 1.05, y0 + 4.35, z + Math.cos(ry) * 1.05, 0, ry);
        G.add('bulb', box(0.2, 0.03, 0.46), x + Math.sin(ry) * 1.05, y0 + 4.28, z + Math.cos(ry) * 1.05, 0, ry);
    }
}
export function addTree(G, x, z, R, y0 = BASE_Y) {
    G.add(0x5a3d26, cyl(0.06, 0.1, 1.2, 6), x, y0 + 0.6, z);
    G.add(0x5a3d26, cyl(0.025, 0.04, 0.5, 5), x + 0.12, y0 + 1.1, z, 0, 0, -0.6);
    const f = 0.42 + R() * 0.25, g = pick(R, [0x3f6b35, 0x4a7a3a, 0x356030, 0x5a8a40]);
    G.add(g, sph(f, 7, 5), x, y0 + 1.45, z); G.add(shade(g, 0.04), sph(f * 0.75, 7, 5), x + 0.22, y0 + 1.75, z - 0.1); G.add(shade(g, -0.03), sph(f * 0.7, 7, 5), x - 0.2, y0 + 1.65, z + 0.16);
    G.add(0x2b2b2e, box(0.6, 0.03, 0.6), x, y0 + 0.02, z);
}
export function addBench(G, x, z, ry, y0 = BASE_Y) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let k = 0; k < 3; k++) G.add(0x6b4423, box(1.0, 0.035, 0.09), x - s * (k * 0.1 - 0.1), y0 + 0.42, z - c * (k * 0.1 - 0.1), 0, ry);
    for (let k = 0; k < 2; k++) G.add(0x6b4423, box(1.0, 0.09, 0.03), x - s * 0.17, y0 + 0.55 + k * 0.12, z - c * 0.17, 0, ry);
    for (const e of [-1, 1]) { G.add(0x26262a, box(0.04, 0.42, 0.34), x + c * e * 0.42, y0 + 0.21, z - s * e * 0.42, 0, ry); G.add(0x26262a, box(0.04, 0.32, 0.04), x + c * e * 0.42 - s * 0.17, y0 + 0.58, z - s * e * 0.42 - c * 0.17, 0, ry); }
}
export function addHydrant(G, x, z, y0 = BASE_Y) {
    G.add(0xc0392b, lathe([[0, 0], [0.11, 0], [0.11, 0.05], [0.08, 0.08], [0.08, 0.38], [0.1, 0.4], [0.07, 0.48], [0, 0.52]], 10, 'hydrant'), x, y0, z);
    G.add(0xc0392b, cyl(0.035, 0.035, 0.26, 6), x, y0 + 0.28, z, 0, 0, Math.PI / 2); G.add('brass', cyl(0.045, 0.045, 0.03, 6), x, y0 + 0.28, z + 0.09, Math.PI / 2);
}
export function addMailbox(G, x, z, ry, decade, y0 = BASE_Y) {
    const c = decade < 1950 ? 0x1f5a3a : 0x24406e;
    G.add(c, roundedBox(0.34, 0.42, 0.3, 1, 0.2), x, y0 + 0.62, z, 0, ry); G.add(c, cyl(0.17, 0.17, 0.3, 10), x, y0 + 0.83, z, 0, ry, Math.PI / 2);
    for (const e of [-1, 1]) G.add(0x26262a, box(0.04, 0.4, 0.04), x + Math.cos(ry) * e * 0.13, y0 + 0.2, z - Math.sin(ry) * e * 0.13, 0, ry);
    G.add(0x26262a, box(0.2, 0.02, 0.02), x + Math.sin(ry) * 0.16, y0 + 0.74, z + Math.cos(ry) * 0.16, 0, ry);
}
export function addNewsstand(G, x, z, ry, y0 = BASE_Y) {
    G.add(0x1f5a3a, roundedBox(1.2, 1.1, 0.7, 1, 0.1), x, y0 + 0.55, z, 0, ry);
    G.add(0x9e2a2b, box(1.35, 0.06, 0.9), x + Math.sin(ry) * 0.1, y0 + 1.2, z + Math.cos(ry) * 0.1, -0.15, ry);
    for (let i = 0; i < 5; i++) G.add(i % 2 ? 0xf3ead2 : 0xe8dcc0, box(0.2, 0.26, 0.02), x + Math.cos(ry) * (i - 2) * 0.22 + Math.sin(ry) * 0.36, y0 + 0.75, z - Math.sin(ry) * (i - 2) * 0.22 + Math.cos(ry) * 0.36, -0.2, ry);
}
export function addTrafficLight(G, x, z, ry, nsAxis, y0 = BASE_Y) {
    G.add(0x2f3a2f, cyl(0.05, 0.06, 2.6, 8), x, y0 + 1.3, z);
    G.add(0x2f3a2f, roundedBox(0.22, 0.6, 0.2, 1, 0.25), x, y0 + 2.7, z, 0, ry);
    const fx = Math.sin(ry) * 0.11, fz = Math.cos(ry) * 0.11;
    G.add(nsAxis ? 'tlA' : 'tlB', sph(0.06, 8, 6), x + fx, y0 + 2.72, z + fz);
    for (const dy of [-0.17, 0.17]) G.add(0x1a1a1a, sph(0.055, 8, 6), x + fx, y0 + 2.72 + dy, z + fz);
    for (const dy of [-0.17, 0, 0.17]) G.add(0x2f3a2f, box(0.16, 0.025, 0.08), x + fx * 1.4, y0 + 2.79 + dy, z + fz * 1.4, 0, ry);
}
export function addPhoneBooth(G, x, z, ry, decade, y0 = BASE_Y) {
    const c = decade < 1970 ? 0x8a1c1c : 0x9a9a9a;
    G.add(c, roundedBox(0.75, 2.1, 0.75, 1, 0.08), x, y0 + 1.05, z, 0, ry);
    for (let i = 0; i < 3; i++) G.add('shop', box(0.5, 0.35, 0.02), x + Math.sin(ry) * 0.38, y0 + 0.8 + i * 0.42, z + Math.cos(ry) * 0.38, 0, ry);
    G.add('bulb', box(0.5, 0.12, 0.02), x + Math.sin(ry) * 0.38, y0 + 2.0, z + Math.cos(ry) * 0.38, 0, ry);
}
export function addUtilityPole(G, x, z, ry, y0 = BASE_Y) {
    G.add(0x5a3d26, cyl(0.07, 0.09, 6.2, 7), x, y0 + 3.1, z);
    G.add(0x5a3d26, box(1.6, 0.08, 0.08), x, y0 + 5.8, z, 0, ry); G.add(0x5a3d26, box(1.1, 0.07, 0.07), x, y0 + 5.4, z, 0, ry);
    for (const e of [-0.7, -0.35, 0.35, 0.7]) G.add(0x9fd3e0, cyl(0.03, 0.04, 0.1, 6), x + Math.cos(ry) * e, y0 + 5.89, z - Math.sin(ry) * e);
    G.add(0x5a5a5f, cyl(0.16, 0.16, 0.45, 8), x + Math.sin(ry) * 0.2, y0 + 4.8, z + Math.cos(ry) * 0.2);
}
export function addCatenaryPole(G, x, z, armDir, y0 = BASE_Y) {
    G.add(0x26262a, cyl(0.06, 0.08, 5.0, 8), x, y0 + 2.5, z);
    G.add(0x26262a, box(2.05, 0.05, 0.05), x + armDir * 1.0, y0 + 4.7, z);
    G.add(0x26262a, box(1.8, 0.03, 0.03), x + armDir * 0.9, y0 + 4.3, z, 0, 0, armDir * 0.2);
    G.add(0x26262a, sph(0.08, 6, 4), x, y0 + 5.05, z);
}
export function addTrolleyStop(G, x, z, ry, decade, y0 = BASE_Y) {
    const c = decade >= 1990 ? 0x9a9a9a : 0x1f5a3a;
    for (const e of [-1, 1]) G.add(c, cyl(0.04, 0.04, 2.3, 6), x + Math.cos(ry) * e * 0.9, y0 + 1.15, z - Math.sin(ry) * e * 0.9);
    G.add(c, box(2.2, 0.06, 1.0), x, y0 + 2.3, z, 0.1, ry);
    G.add('shop', box(1.8, 1.4, 0.02), x - Math.sin(ry) * 0.4, y0 + 1.2, z - Math.cos(ry) * 0.4, 0, ry);
    addBench(G, x - Math.sin(ry) * 0.15, z - Math.cos(ry) * 0.15, ry, y0);
}

// ── PEOPLE ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const PERSON_MATS = { __vc: MATS.__vc, __vcg: MATS.__vcg, neon: MATS.neon2, brass: MATS.brass, chrome: MATS.chrome, metal: MATS.metal };
/** An articulated sim in decade clothing; opts.instrument: sax|trumpet|trombone|clarinet|bass|drums|piano|vocal.
 *  Returns a Group with userData.limbs {lArm,rArm,lLeg,rLeg} for the walk cycle. */
export function buildPerson(era, seed, opts = {}) {
    const R = rng(seed), N = era.npc, female = opts.female ?? R() < 0.5;
    const skin = pick(R, [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x7a4b2a, 0x5c3a1e]);
    const cloth = opts.cloth ?? pick(R, N.colors), cloth2 = opts.cloth2 ?? shade(pick(R, N.colors), -0.08), hair = pick(R, [0x1e1e1e, 0x3b2a1a, 0x6b4423, 0xb8860b, 0x8b8b8b]);
    const shoe = 0x1a1a1a, hatC = pick(R, [0x2b2b2b, 0x4a3728, 0x6b5b4a, cloth]), acc = pick(R, [0x5a3d26, 0x1e1e1e, 0xb22222]), shirt = pick(R, [0xf5f5f5, 0xe8dcc0, 0xdfe7ef]);
    const g = new THREE.Group(), body = new Merger({ instanceBoxes: false });
    const C = N.clothing, long = C === 'longcoat', dress = female && (C === 'flapper' || C === 'fullskirt' || (N.hem === 'long' && R() < 0.5) || (C === 'suit' && R() < 0.5));
    body.add(cloth, roundedBox(0.3, 0.36, 0.18, 1, 0.25), 0, 0.66, 0);
    body.add(cloth2, roundedBox(0.28, 0.12, 0.17, 1, 0.25), 0, 0.46, 0);
    body.add(acc, box(0.29, 0.03, 0.175), 0, 0.51, 0);
    if (!dress && !long) for (let k = 0; k < 3; k++) body.add(0x1e1e1e, sph(0.012, 4, 3), 0, 0.58 + k * 0.07, 0.093);
    if (long) { body.add(cloth, cyl(0.17, 0.25, 0.44, 10), 0, 0.35, 0); body.add(shade(cloth, -0.06), box(0.03, 0.42, 0.02), 0, 0.38, 0.2); }
    if (dress) {
        body.add(cloth, cyl(0.15, C === 'fullskirt' ? 0.32 : 0.22, 0.34, 12), 0, 0.33, 0);
        if (C === 'flapper') for (let k = 0; k < 3; k++) body.add(cloth2, torus(0.2 + k * 0.012, 0.012, 4, 16), 0, 0.22 + k * 0.08, 0, Math.PI / 2);
        if (C === 'fullskirt') body.add(0xf5f5f5, torus(0.31, 0.015, 4, 18), 0, 0.17, 0, Math.PI / 2);
    }
    if (C === 'suit' || C === 'shoulderpad' || C === 'longcoat') { body.add(shirt, box(0.08, 0.2, 0.02), 0, 0.72, 0.093); body.add(acc, box(0.035, 0.16, 0.02), 0, 0.7, 0.1); for (const s of [-1, 1]) body.add(cloth2, box(0.05, 0.18, 0.02), s * 0.06, 0.72, 0.096, 0, 0, s * 0.25); }
    if (C === 'shoulderpad') for (const s of [-1, 1]) body.add(cloth, roundedBox(0.12, 0.06, 0.18, 1, 0.3), s * 0.17, 0.84, 0);
    if (C === 'flared' || C === 'baggy') body.add(shade(cloth, 0.1), box(0.31, 0.06, 0.185), 0, 0.78, 0);
    body.add(skin, cyl(0.05, 0.055, 0.07, 6), 0, 0.88, 0);
    body.add(skin, roundedBox(0.17, 0.2, 0.18, 1, 0.45), 0, 1.0, 0);
    body.add(skin, box(0.03, 0.045, 0.03), 0, 0.99, 0.095);
    for (const s of [-1, 1]) { body.add(0x111111, sph(0.014, 4, 3), s * 0.04, 1.02, 0.088); body.add(skin, sph(0.025, 4, 3), s * 0.09, 1.0, 0); }
    body.add(0x7a2a2a, box(0.05, 0.012, 0.01), 0, 0.945, 0.09);
    for (const s of [-1, 1]) { body.add(hair, box(0.045, 0.012, 0.01), s * 0.045, 1.045, 0.09, 0, 0, s * -0.12); body.add(shirt, box(0.07, 0.03, 0.04), s * 0.045, 0.86, 0.075, 0, 0, s * 0.5); }   // brows, collar
    if (R() < 0.3) { for (const s of [-1, 1]) body.add(0x1e1e1e, torus(0.028, 0.006, 4, 10), s * 0.04, 1.02, 0.096); body.add(0x1e1e1e, box(0.025, 0.006, 0.006), 0, 1.025, 0.096); }   // spectacles
    if (female && R() < 0.6) for (const s of [-1, 1]) body.add(0xd4af37, sph(0.012, 4, 3), s * 0.092, 0.975, 0.005);   // earrings
    body.add(hair, roundedBox(0.18, 0.08, 0.19, 1, 0.45), 0, 1.08, -0.01);
    if (female) { if (C === 'flapper') body.add(hair, roundedBox(0.19, 0.12, 0.2, 1, 0.45), 0, 1.04, -0.005); else body.add(hair, sph(0.07, 6, 4), 0, 1.02, -0.1); }
    else if (R() < 0.2 && era.decade >= 1960) body.add(hair, roundedBox(0.12, 0.05, 0.03, 1, 0.4), 0, 0.93, 0.085);
    const hat = opts.hat ?? (female ? N.hat.f : N.hat.m);
    if (hat === 'fedora' || hat === 'bowler') { body.add(hatC, cyl(0.17, 0.17, 0.015, 14), 0, 1.115, 0); body.add(hatC, hat === 'bowler' ? hemi(0.1, 10, 5) : cyl(0.085, 0.1, 0.11, 10), 0, hat === 'bowler' ? 1.12 : 1.175, 0); body.add(hat === 'bowler' ? 0x111111 : acc, cyl(0.101, 0.101, 0.025, 10), 0, 1.135, 0); if (hat === 'fedora') body.add(shade(hatC, -0.05), box(0.02, 0.03, 0.12), 0, 1.23, 0); }
    else if (hat === 'cloche') { body.add(hatC, hemi(0.12, 10, 5), 0, 1.06, 0); body.add(hatC, cyl(0.14, 0.135, 0.03, 12), 0, 1.06, 0.01); body.add(acc, torus(0.12, 0.01, 4, 12), 0, 1.08, 0, Math.PI / 2); }
    else if (hat === 'headband') { body.add(acc, torus(0.095, 0.012, 4, 14), 0, 1.07, 0, Math.PI / 2); body.add(0xf5f5f5, cone(0.02, 0.14, 5), 0.06, 1.14, 0.06, 0, 0, -0.3); }
    else if (hat === 'victory') body.add(hatC, roundedBox(0.2, 0.05, 0.2, 1, 0.4), 0, 1.12, 0);
    else if (hat === 'cap') { body.add(hatC, hemi(0.1, 8, 4), 0, 1.09, 0); body.add(hatC, box(0.12, 0.015, 0.1), 0, 1.1, 0.1); }
    else if (hat === 'porkpie') { body.add(hatC, cyl(0.14, 0.14, 0.015, 12), 0, 1.115, 0); body.add(hatC, cyl(0.09, 0.09, 0.07, 10), 0, 1.155, 0); }
    if (C === 'techwear') body.add('neon', box(0.3, 0.015, 0.01), 0, 0.72, 0.095);
    if (!opts.instrument && R() < 0.22) body.add(acc, roundedBox(0.2, 0.15, 0.05, 1, 0.2), 0.25, 0.32, 0);
    if (opts.instrument) addInstrument(body, opts.instrument);
    g.add(body.build(PERSON_MATS));
    const limb = (len, w, col, foot) => {
        const pivot = new THREE.Group(), L = new Merger({ instanceBoxes: false });
        L.add(col, roundedBox(w, len, w, 1, 0.35), 0, -len / 2, 0);
        if (foot) { L.add(shoe, roundedBox(w * 1.1, 0.06, w * 1.9, 1, 0.4), 0, -len - 0.01, w * 0.35); if (C === 'flared') L.add(col, cyl(w * 0.5, w * 0.85, 0.12, 8), 0, -len + 0.05, 0); }
        else { L.add(cloth, cyl(w * 0.62, w * 0.62, 0.04, 8), 0, -len + 0.06, 0); L.add(skin, sph(w * 0.55, 6, 4), 0, -len - 0.02, 0); }
        pivot.add(L.build(PERSON_MATS)); return pivot;
    };
    const legC = dress || long ? skin : cloth2, armC = C === 'flapper' && female ? skin : cloth;
    const lArm = limb(0.36, 0.08, armC, false), rArm = limb(0.36, 0.08, armC, false), lLeg = limb(0.4, 0.1, legC, true), rLeg = limb(0.4, 0.1, legC, true);
    lArm.position.set(-0.2, 0.82, 0); rArm.position.set(0.2, 0.82, 0); lLeg.position.set(-0.08, 0.42, 0); rLeg.position.set(0.08, 0.42, 0);
    if (opts.instrument) { lArm.rotation.x = -1.0; rArm.rotation.x = -0.9; lArm.rotation.z = 0.35; rArm.rotation.z = -0.35; }
    g.add(lArm, rArm, lLeg, rLeg); g.userData.limbs = { lArm, rArm, lLeg, rLeg };
    g.userData.phase = R() * TAU; g.userData.instrument = opts.instrument || null;
    g.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = false; } });
    return g;
}
function addInstrument(B, kind) {
    if (kind === 'sax') {   // body tube, bow, bell, neck, mouthpiece, key cups
        B.add('brass', cyl(0.03, 0.045, 0.34, 10), 0.04, 0.62, 0.16, 0.15); B.add('brass', torus(0.06, 0.035, 6, 10, Math.PI), 0.04, 0.44, 0.2, 0, Math.PI / 2, 0);
        B.add('brass', lathe([[0.045, 0], [0.05, 0.05], [0.075, 0.12], [0.08, 0.13]], 12, 'saxbell'), 0.04, 0.48, 0.27); B.add('brass', cyl(0.015, 0.02, 0.12, 8), 0.04, 0.82, 0.13, -0.7);
        B.add(0x111111, cyl(0.01, 0.013, 0.05, 6), 0.04, 0.87, 0.08, -1.2); for (let k = 0; k < 5; k++) B.add('brass', cyl(0.014, 0.014, 0.012, 8), 0.075, 0.5 + k * 0.06, 0.18, 0, 0, Math.PI / 2);
    } else if (kind === 'trumpet') {
        B.add('brass', cyl(0.016, 0.016, 0.3, 8), 0, 0.92, 0.26, Math.PI / 2); B.add('brass', lathe([[0.016, 0], [0.025, 0.08], [0.06, 0.15], [0.065, 0.16]], 12, 'tpbell'), 0, 0.92, 0.41, Math.PI / 2);
        for (let k = 0; k < 3; k++) B.add('brass', cyl(0.013, 0.013, 0.08, 6), -0.02 + k * 0.02, 0.95, 0.22); B.add('brass', torus(0.04, 0.01, 4, 8), 0, 0.88, 0.24, 0, Math.PI / 2);
    } else if (kind === 'clarinet') {
        B.add(0x111111, cyl(0.016, 0.02, 0.5, 8), 0, 0.72, 0.22, 0.55); B.add('chrome', lathe([[0.02, 0], [0.04, 0.05], [0.045, 0.06]], 10, 'clbell'), 0, 0.5, 0.35, 0.55 + Math.PI);
    } else if (kind === 'trombone') {
        B.add('brass', cyl(0.012, 0.012, 0.7, 6), 0.02, 0.92, 0.4, Math.PI / 2); B.add('brass', cyl(0.012, 0.012, 0.7, 6), 0.06, 0.92, 0.4, Math.PI / 2);
        B.add('brass', torus(0.02, 0.008, 4, 8, Math.PI), 0.04, 0.92, 0.75, Math.PI / 2); B.add('brass', lathe([[0.012, 0], [0.03, 0.12], [0.08, 0.2]], 12, 'tbbell'), -0.04, 0.95, 0.2, Math.PI / 2);
    } else if (kind === 'bass') {   // upright double bass standing beside the player
        B.add(0x7a3e1d, roundedBox(0.36, 0.55, 0.14, 1, 0.45), 0.22, 0.42, 0.18); B.add(0x7a3e1d, roundedBox(0.3, 0.3, 0.13, 1, 0.45), 0.22, 0.78, 0.18);
        B.add(0x1e1e1e, box(0.05, 0.62, 0.03), 0.22, 1.15, 0.24); B.add(0x1e1e1e, roundedBox(0.06, 0.12, 0.05, 1, 0.3), 0.22, 1.5, 0.22);
        for (const s of [-1, 1]) B.add(0x111111, box(0.015, 0.12, 0.01), 0.22 + s * 0.08, 0.6, 0.255); B.add(0x2b2b2b, cyl(0.008, 0.008, 0.2, 4), 0.22, 0.08, 0.18);
    } else if (kind === 'drums') {  // kit in front of the drummer
        B.add(0xf5f5f5, cyl(0.2, 0.2, 0.3, 14), 0, 0.2, 0.42, Math.PI / 2); B.add(0x9e1b32, torus(0.2, 0.02, 4, 14), 0, 0.2, 0.57); B.add(0x9e1b32, torus(0.2, 0.02, 4, 14), 0, 0.2, 0.27);
        B.add(0xd9d9d9, cyl(0.13, 0.13, 0.1, 12), -0.25, 0.55, 0.28); B.add(0xd9d9d9, cyl(0.11, 0.11, 0.12, 12), 0.18, 0.5, 0.38);
        for (const [x, y] of [[-0.42, 0.85], [0.38, 0.9]]) { B.add('brass', cyl(0.2, 0.2, 0.01, 14), x, y, 0.32); B.add('metal', cyl(0.01, 0.01, y, 4), x, y / 2, 0.32); }
        for (const s of [-1, 1]) B.add(0xe8dcc0, cyl(0.006, 0.006, 0.3, 4), s * 0.12, 0.62, 0.15, 0.9);
    } else if (kind === 'piano') {  // a little upright the player sits at
        B.add(0x1e1410 | GLOSS, roundedBox(1.0, 0.9, 0.36, 1, 0.08), 0, 0.45, 0.42); B.add(0xf5f5f5, box(0.86, 0.03, 0.12), 0, 0.62, 0.24);
        for (let k = 0; k < 10; k++) B.add(0x111111, box(0.03, 0.02, 0.07), -0.38 + k * 0.085, 0.64, 0.22);
        B.add(0x1e1410 | GLOSS, box(1.0, 0.05, 0.3), 0, 0.92, 0.42); B.add('brass', cyl(0.03, 0.03, 0.05, 6), -0.4, 0.97, 0.42); B.add(0xf3ead2, box(0.3, 0.2, 0.02), 0.1, 0.78, 0.26, -0.25);
    } else if (kind === 'vocal') { B.add('chrome', cyl(0.008, 0.012, 1.0, 6), 0, 0.5, 0.25); B.add('chrome', roundedBox(0.05, 0.07, 0.04, 1, 0.45), 0, 1.02, 0.22); B.add(0x26262a, cyl(0.12, 0.12, 0.02, 10), 0, 0.01, 0.25); }
}
export function animatePerson(p, t, moving, dancing = false) {
    const L = p.userData.limbs; if (!L) return;
    const body = p.children[0];
    if (p.userData.instrument) { const s = Math.sin(t * 6 + p.userData.phase); body.rotation.z = s * 0.05; body.position.y = Math.max(0, s) * 0.02; return; }
    if (dancing) { const s = Math.sin(t * 8 + p.userData.phase); L.lArm.rotation.x = -1.2 + s * 0.5; L.rArm.rotation.x = -1.2 - s * 0.5; L.lLeg.rotation.x = s * 0.4; L.rLeg.rotation.x = -s * 0.4; body.position.y = Math.abs(s) * 0.04; return; }
    const s = moving ? Math.sin(t * 7 + p.userData.phase) * 0.6 : 0;
    L.lArm.rotation.x = s; L.rArm.rotation.x = -s; L.lLeg.rotation.x = -s * 0.8; L.rLeg.rotation.x = s * 0.8; body.position.y = 0;
}

// ── CARS ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const CAR_MATS = { __vc: MATS.__vc, __vcg: MATS.__vcg, chrome: MATS.chrome, head: MATS.head, tail: MATS.tail, win: MATS.win };
/** A decade-true car, nose toward -z. Kinds: runabout (Model-T), sedan20, streamline, fins, sixties, wedge, boxy, rounded, ev (+ taxis). */
export function buildCar(era, seed) {
    const R = rng(seed), C = era.car, kind = C.kind, taxi = R() < 0.12;
    const paint = (taxi ? 0xf2c14e : pick(R, C.colors)) | GLOSS, dark = 0x151515, seat = 0x5a3d26, chromeK = 'chrome';
    const G = new Merger({ instanceBoxes: false }), wr = C.wheelR, old = kind === 'runabout' || kind === 'sedan20';
    const L = old ? 2.3 : kind === 'fins' ? 3.0 : 2.7, Wd = old ? 1.05 : 1.2;
    const axles = [-L * 0.33, L * 0.33];
    for (const z of axles) for (const s of [-1, 1]) {
        G.add(dark, torus(wr * 0.78, wr * 0.24, 6, 14), s * Wd / 2, wr, z, 0, Math.PI / 2);
        G.add(old ? 0xf5f5f5 : dark, torus(wr * 0.62, wr * 0.06, 4, 14), s * (Wd / 2 + 0.035), wr, z, 0, Math.PI / 2);
        G.add(chromeK, cyl(wr * 0.32, wr * 0.32, 0.06, 10), s * (Wd / 2 + 0.02), wr, z, 0, 0, Math.PI / 2);
        if (C.spokes) for (let k = 0; k < 6; k++) G.add(0xe8dcc0, box(0.02, wr * 1.1, 0.02), s * Wd / 2, wr, z, k * Math.PI / 6);
    }
    if (old) {
        G.add(dark, box(Wd * 0.8, 0.1, L * 0.95), 0, wr + 0.05, 0);
        G.add(paint, roundedBox(Wd * 0.7, 0.38, L * 0.32, 1, 0.2), 0, wr + 0.3, -L * 0.25);
        for (let k = 0; k < 4; k++) G.add(dark, box(0.01, 0.2, 0.05), Wd * 0.351, wr + 0.3, -L * 0.33 + k * 0.08);
        G.add(chromeK, roundedBox(Wd * 0.6, 0.48, 0.06, 1, 0.3), 0, wr + 0.32, -L * 0.42);
        G.add(dark, box(Wd * 0.48, 0.36, 0.02), 0, wr + 0.32, -L * 0.455);
        G.add(chromeK, sph(0.035, 6, 4), 0, wr + 0.6, -L * 0.42);
        for (const z of axles) for (const s of [-1, 1]) G.add(paint, cyl(wr * 1.12, wr * 1.12, 0.24, 12, true), s * Wd / 2, wr + 0.03, z, 0, 0, Math.PI / 2, 1, 1, 0.6);
        for (const s of [-1, 1]) G.add(dark, box(0.2, 0.035, L * 0.38), s * (Wd / 2 + 0.05), wr + 0.02, 0);
        if (kind === 'runabout') {
            G.add(paint, roundedBox(Wd * 0.8, 0.32, L * 0.36, 1, 0.2), 0, wr + 0.3, L * 0.1);
            G.add(seat, roundedBox(Wd * 0.7, 0.28, 0.2, 1, 0.3), 0, wr + 0.56, L * 0.17); G.add(seat, roundedBox(Wd * 0.7, 0.1, 0.36, 1, 0.3), 0, wr + 0.46, L * 0.08);
            G.add(dark, torus(0.11, 0.015, 4, 12), -0.2, wr + 0.66, -L * 0.04, 1.1); G.add(dark, cyl(0.012, 0.012, 0.3, 4), -0.2, wr + 0.55, -L * 0.07, 1.1);
            G.add('win', box(Wd * 0.7, 0.3, 0.02), 0, wr + 0.65, -L * 0.1, -0.15);
            G.add(dark, roundedBox(Wd * 0.84, 0.04, L * 0.34, 1, 0.3), 0, wr + 1.06, L * 0.1);
            for (const s of [-1, 1]) for (const z of [-0.05, 0.25]) G.add(dark, cyl(0.015, 0.015, 0.55, 4), s * Wd * 0.38, wr + 0.8, L * z);
            G.add(chromeK, lathe([[0.01, 0], [0.04, 0.1], [0.07, 0.16]], 8, 'horn'), Wd * 0.45, wr + 0.5, -L * 0.3, -Math.PI / 2);
        } else {
            G.add(paint, roundedBox(Wd * 0.82, 0.62, L * 0.48, 1, 0.12), 0, wr + 0.62, L * 0.12);
            for (const s of [-1, 1]) for (const z of [-0.08, 0.2]) G.add('win', box(0.02, 0.26, L * 0.17), s * Wd * 0.415, wr + 0.74, L * z + 0.1);
            G.add('win', box(Wd * 0.7, 0.26, 0.02), 0, wr + 0.74, -L * 0.12);
            G.add(dark, roundedBox(Wd * 0.86, 0.05, L * 0.5, 1, 0.3), 0, wr + 0.95, L * 0.12);
            G.add(dark, torus(wr * 0.8, wr * 0.22, 6, 12), 0, wr + 0.4, L * 0.5);
            for (const s of [-1, 1]) G.add(chromeK, box(0.02, 0.02, 0.1), s * Wd * 0.42, wr + 0.6, 0);
        }
        for (const s of [-1, 1]) { G.add(chromeK, lathe([[0.04, 0], [0.09, 0.06], [0.1, 0.12]], 10, 'drumlamp'), s * Wd * 0.32, wr + 0.55, -L * 0.42, -Math.PI / 2); G.add('head', sph(0.075, 8, 6), s * Wd * 0.32, wr + 0.55, -L * 0.5); G.add('tail', sph(0.04, 6, 4), s * Wd * 0.35, wr + 0.35, L * 0.48); }
    } else {
        const low = kind === 'wedge' || kind === 'ev' || kind === 'boxy', bodyH = low ? 0.42 : 0.5, cabH = kind === 'wedge' ? 0.32 : 0.42;
        const round = kind === 'streamline' || kind === 'rounded' ? 0.4 : kind === 'boxy' ? 0.08 : 0.2;
        G.add(paint, roundedBox(Wd, bodyH, L, kind === 'boxy' || kind === 'wedge' ? 1 : 2, round), 0, wr + bodyH / 2, 0);
        const cabL = L * (kind === 'fins' ? 0.42 : 0.48), cabZ = kind === 'streamline' ? L * 0.08 : L * 0.05;
        G.add(taxi ? (0xf2c14e | GLOSS) : paint, roundedBox(Wd * 0.86, cabH, cabL, 1, kind === 'streamline' || kind === 'rounded' || kind === 'ev' ? 0.45 : 0.15), 0, wr + bodyH + cabH / 2 - 0.02, cabZ);
        for (const s of [-1, 1]) G.add('win', box(0.02, cabH * 0.62, cabL * 0.8), s * Wd * 0.435, wr + bodyH + cabH * 0.48, cabZ);
        for (const s of [-1, 1]) G.add(paint, box(0.025, cabH * 0.62, 0.05), s * Wd * 0.437, wr + bodyH + cabH * 0.48, cabZ);
        G.add('win', box(Wd * 0.74, cabH * 0.62, 0.02), 0, wr + bodyH + cabH * 0.48, cabZ - cabL / 2 - 0.005, -0.3);
        G.add('win', box(Wd * 0.74, cabH * 0.55, 0.02), 0, wr + bodyH + cabH * 0.46, cabZ + cabL / 2 + 0.005, 0.3);
        for (const z of axles) for (const s of [-1, 1]) G.add(dark, cyl(wr * 1.05, wr * 1.05, 0.06, 12, true), s * (Wd / 2 - 0.01), wr + 0.02, z, 0, 0, Math.PI / 2);
        if (kind === 'streamline') for (const z of axles) for (const s of [-1, 1]) G.add(paint, sph(wr * 1.25, 10, 6), s * Wd * 0.46, wr + 0.18, z, 0, 0, 0, 0.6, 0.75, 1.5);
        if (kind === 'fins') for (const s of [-1, 1]) { G.add(paint, box(0.06, 0.34, 0.75), s * Wd * 0.42, wr + bodyH + 0.12, L * 0.38, -0.25); G.add('tail', cone(0.05, 0.16, 8), s * Wd * 0.42, wr + bodyH + 0.08, L / 2 + 0.03, Math.PI / 2); }
        G.add(chromeK, roundedBox(Wd * 1.02, 0.1, 0.1, 1, 0.4), 0, wr + 0.08, -L / 2 - 0.04);
        G.add(chromeK, roundedBox(Wd * 1.02, 0.1, 0.1, 1, 0.4), 0, wr + 0.08, L / 2 + 0.04);
        if (kind !== 'ev') { G.add(chromeK, box(Wd * 0.55, 0.16, 0.03), 0, wr + 0.24, -L / 2 - 0.01); for (let k = 0; k < 5; k++) G.add(dark, box(Wd * 0.5, 0.012, 0.035), 0, wr + 0.18 + k * 0.03, -L / 2 - 0.02); }
        else { G.add('head', box(Wd * 0.9, 0.035, 0.03), 0, wr + bodyH - 0.06, -L / 2 - 0.01); G.add('tail', box(Wd * 0.9, 0.035, 0.03), 0, wr + bodyH - 0.06, L / 2 + 0.01); }
        for (const s of [-1, 1]) {
            if (kind !== 'ev') G.add('head', kind === 'boxy' || kind === 'wedge' ? box(0.22, 0.08, 0.03) : sph(0.08, 8, 6), s * Wd * 0.33, wr + 0.3, -L / 2 - 0.005);
            if (kind !== 'fins' && kind !== 'ev') G.add('tail', box(0.16, 0.07, 0.03), s * Wd * 0.38, wr + 0.3, L / 2 + 0.005);
            G.add(dark, roundedBox(0.04, 0.08, 0.12, 1, 0.3), s * (Wd / 2 + 0.03), wr + bodyH + 0.04, cabZ - cabL / 2 + 0.05);
            G.add(chromeK, box(0.02, 0.02, 0.1), s * (Wd / 2 + 0.005), wr + bodyH - 0.05, cabZ);
        }
        if (kind === 'sixties' || kind === 'fins' || kind === 'streamline') G.add(chromeK, box(0.02, 0.02, L * 0.9), Wd / 2 + 0.005, wr + 0.32, 0);
        if (kind === 'sixties' || kind === 'fins') G.add(chromeK, box(0.02, 0.02, L * 0.9), -Wd / 2 - 0.005, wr + 0.32, 0);
        G.add(dark, box(0.25, 0.08, 0.02), 0, wr + 0.18, L / 2 + 0.05);
        if (era.decade >= 1950 && R() < 0.3) G.add(chromeK, cyl(0.006, 0.006, 0.7, 4), Wd * 0.4, wr + bodyH + 0.35, L * 0.3);
    }
    if (taxi) { G.add(0x111111, roundedBox(0.35, 0.12, 0.16, 1, 0.3), 0, wr + (old ? 1.05 : 0.95), 0); for (let k = 0; k < 6; k++) G.add(k % 2 ? 0x111111 : 0xf5f5f5, box(0.06, 0.05, 0.02), Wd / 2 + 0.005, wr + 0.38, -0.2 + k * 0.08); }
    const car = G.build(CAR_MATS); car.userData.length = L; car.userData.taxi = taxi;
    car.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = false; } });
    return car;
}

/** The streetcar: two-tone body, clerestory, bench windows, trucks with wheels, trolley pole to the wire, cowcatchers. Nose toward -z. */
export function buildTrolley(era, seed) {
    const R = rng(seed), modern = era.decade >= 1990;
    const paint = (modern ? 0xd7263d : pick(R, [0x1f6f4a, 0xb22222, 0xc9a24b])) | GLOSS, cream = 0xf3ead2, dark = 0x1a1a1a;
    const G = new Merger({ instanceBoxes: false }), L = 5.4, W = 1.45;
    G.add(paint, roundedBox(W, 0.7, L, 1, 0.15), 0, 0.68, 0);
    G.add(cream, roundedBox(W * 0.98, 0.62, L * 0.98, 1, 0.12), 0, 1.34, 0);
    G.add(paint, roundedBox(W * 1.02, 0.12, L * 1.0, 1, 0.4), 0, 1.7, 0);
    G.add(paint, roundedBox(W * 0.62, 0.2, L * 0.86, 1, 0.4), 0, 1.86, 0);
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) G.add('win', box(0.02, 0.42, L / 8 * 0.78), s * W * 0.5, 1.36, -L / 2 + (k + 0.5) * L / 8);
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) G.add('win', box(0.02, 0.1, L / 6 * 0.7), s * W * 0.31, 1.86, -L / 2 + 0.5 + (k + 0.5) * (L - 1) / 6);
    for (const s of [-1, 1]) { G.add('win', box(W * 0.8, 0.44, 0.02), 0, 1.36, s * L / 2); G.add('head', sph(0.09, 8, 6), 0, 0.8, s * (L / 2 + 0.02)); G.add(dark, box(0.5, 0.12, 0.02), 0, 1.6, s * (L / 2 + 0.02)); }
    G.add(cream, box(W * 1.01, 0.05, L * 0.99), 0, 1.02, 0);
    for (const z of [-L * 0.32, L * 0.32]) { G.add(dark, roundedBox(W * 0.9, 0.25, 1.1, 1, 0.2), 0, 0.24, z); for (const s of [-1, 1]) for (const dz of [-0.35, 0.35]) G.add(dark, cyl(0.22, 0.22, 0.08, 12), s * W * 0.42, 0.22, z + dz, 0, 0, Math.PI / 2); }
    G.add(dark, cyl(0.022, 0.022, 2.4, 5), 0, 2.75, L * 0.2, -0.72); G.add(dark, cyl(0.04, 0.04, 0.12, 6), 0, 3.6, L * 0.2 - 1.6);
    G.add(dark, box(0.3, 0.12, 0.3), 0, 2.0, L * 0.2);
    G.add(dark, box(W * 0.9, 0.06, 0.3), 0, 0.14, -L / 2 - 0.2, 0.4); G.add(dark, box(W * 0.9, 0.06, 0.3), 0, 0.14, L / 2 + 0.2, -0.4);
    G.add('chrome', lathe([[0, 0], [0.08, 0.02], [0.09, 0.1], [0, 0.12]], 10, 'bell'), 0, 1.99, -L * 0.3);
    for (const s of [-1, 1]) {
        G.add(0x111111, box(0.6, 0.16, 0.03), 0, 1.79, s * (L / 2 + 0.01));                                   // destination box
        G.add(0xf3ead2, box(0.52, 0.1, 0.02), 0, 1.79, s * (L / 2 + 0.03));                                   // destination roller
        G.add(dark, box(0.18, 0.03, 0.1), 0, 0.92, s * (L / 2 + 0.06));                                       // headlamp visor
        for (const z of [-L * 0.36, L * 0.36]) { G.add(dark, box(0.12, 0.04, 0.7), s * (W / 2 + 0.06), 0.36, z); G.add('chrome', cyl(0.015, 0.015, 0.6, 5), s * (W / 2 + 0.02), 1.15, z + 0.4); }   // steps, grab rails
    }
    for (let k = 0; k < 5; k++) G.add(dark, roundedBox(0.16, 0.08, 0.16, 1, 0.4), 0, 1.99, -L * 0.36 + k * L * 0.18);   // roof ventilators
    const t = G.build(CAR_MATS); t.traverse((n) => { if (n.isMesh) n.castShadow = true; }); return t;
}

/** Census: build one of every model for an era and count parts / tris / draws (tools/model_census.mjs gates on it). */
export function census(era) {
    const rows = [];
    const take = (name, obj) => {
        let tris = 0, draws = 0, parts = 0;
        obj.traverse((n) => { if (n.isMesh) { draws++; tris += n.isInstancedMesh ? n.count * 12 : (n.geometry.index ? n.geometry.index.count / 3 : n.geometry.attributes.position.count / 3); } if (n.userData.parts) parts += n.userData.parts; });
        rows.push({ name, tris: Math.round(tris), draws, parts });
    };
    for (const zone of ['R', 'C', 'I', 'J']) { const G = new Merger(); addBuilding(G, era, 0, 0, 3.8, 5.4, 8, zone, 0, 1234, { sides: [1, 1, 1, 0] }); take('building-' + zone, G.build(MATS)); }
    { const G = new Merger(); addConstruction(G, 0, 0, 3.8, 5.4, 10, 0.5, 9); take('construction', G.build(MATS)); }
    { const G = new Merger(); addLamp(G, era, 0, 0); take('lamp', G.build(MATS)); }
    take('person', buildPerson(era, 42)); take('musician', buildPerson(era, 43, { instrument: 'sax' })); take('car', buildCar(era, 7)); take('trolley', buildTrolley(era, 3));
    return rows;
}
