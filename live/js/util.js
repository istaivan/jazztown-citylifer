// util.js — JazzTown CityLifer v3.00 (Claude, 2026-12-02). Seeded randomness, geometry helpers and the Merger every
// model is built with. Spiritual guide: Flight of the Flightless's HD fleet (live/hd-models.js) — low poly, rounded and
// chamfered parts, real sub-parts and greebles, then as few draw calls as the detail allows:
//   * string keys  -> one merged mesh per shared material (glass, lit windows, bulbs, neon, brass, iron)
//   * number keys  -> a COLOUR: merged into one vertex-coloured mesh (matte) or, with GLOSS set, a glossy one —
//                     so every building, sim and car gets its own palette without a material each
//   * box() parts  -> instanced unit cubes (scale carries the size), so ten thousand window panes, sills and lintels
//                     cost a matrix each, not 36 vertices each.
import * as THREE from 'three';

export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export const pick = (R, arr) => arr[Math.floor(R() * arr.length) % arr.length];
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const GLOSS = 0x1000000;                       // add to a colour key for the glossy vertex-colour mesh
export function shade(hex, dl = 0, ds = 0, dh = 0) { const c = new THREE.Color(hex); c.offsetHSL(dh, ds, dl); return c.getHex(); }

const _geo = new Map();
function cached(key, make) { let g = _geo.get(key); if (!g) { g = make(); g.userData.shared = true; _geo.set(key, g); } return g; }
export const UNIT_BOX = cached('unitbox', () => new THREE.BoxGeometry(1, 1, 1));

/** FOTF's roundedBox (hd-models.js): every edge swept on a quarter arc — the "rounder" half of the HD look. */
export function roundedBox(w, h, d, seg = 1, round = 0.18) {
    const key = `rb:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}:${seg}:${round}`;
    return cached(key, () => {
        const r = Math.min(w, h, d) * round, E = [w / 2, h / 2, d / 2], S = 2 * seg + 1, g = new THREE.BoxGeometry(2, 2, 2, S, S, S);
        const P = g.attributes.position, N = g.attributes.normal, dv = new THREE.Vector3(), q = [0, 0, 0];
        for (let i = 0; i < P.count; i++) {
            for (let a = 0; a < 3; a++) { const k = Math.round((P.getComponent(i, a) + 1) / 2 * S), j = Math.min(k, S - k), sgn = k < S / 2 ? -1 : 1;
                q[a] = sgn * (E[a] - r); dv.setComponent(a, sgn * Math.tan((seg - Math.min(j, seg)) / seg * Math.PI / 4)); }
            dv.normalize(); P.setXYZ(i, q[0] + dv.x * r, q[1] + dv.y * r, q[2] + dv.z * r); N.setXYZ(i, dv.x, dv.y, dv.z);
        }
        g.computeBoundingBox(); g.userData.rounded = true; return g;
    });
}
/** A plain cuboid part. Inside a Merger it becomes an instance of UNIT_BOX (never a standalone entity). */
export const box = (w, h, d) => cached(`bx:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`, () => { const g = new THREE.BoxGeometry(w, h, d); g.userData.box = [w, h, d]; return g; });
export const cyl = (rt, rb, h, s = 10, open = false) => cached(`cy:${rt}:${rb}:${h}:${s}:${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open));
export const sph = (r, ws = 10, hs = 8) => cached(`sp:${r}:${ws}:${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
export const hemi = (r, ws = 12, hs = 6) => cached(`he:${r}:${ws}:${hs}`, () => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2));
export const cone = (r, h, s = 10) => cached(`co:${r}:${h}:${s}`, () => new THREE.ConeGeometry(r, h, s));
export const torus = (r, t, rs = 6, ts = 14, arc = Math.PI * 2) => cached(`to:${r}:${t}:${rs}:${ts}:${arc.toFixed(3)}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
export const plane = (w, h) => cached(`pl:${w}:${h}`, () => new THREE.PlaneGeometry(w, h));
/** a lathe (bells, vases, column bases): points [[r,y],...] */
export const lathe = (pts, seg = 12, key = '') => cached(`la:${key || JSON.stringify(pts)}:${seg}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _col = new THREE.Color();

/** Collects parts; build() returns one Group of merged + instanced meshes. */
export class Merger {
    constructor({ instanceBoxes = true } = {}) { this.parts = new Map(); this.inst = new Map(); this.instanceBoxes = instanceBoxes; this.count = 0; }
    /** add(key, geometry, x,y,z, rx,ry,rz, sx,sy,sz) — key: material name (string) or colour (number, + GLOSS) */
    add(key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); this.count++;
        const b = geo.userData.box;
        if (b && this.instanceBoxes) {
            _s.set(sx * b[0], sy * b[1], sz * b[2]); _m.compose(_p, _q, _s);
            let L = this.inst.get(key); if (!L) this.inst.set(key, (L = []));
            L.push(_m.clone()); return this;
        }
        _s.set(sx, sy, sz); _m.compose(_p, _q, _s);
        let L = this.parts.get(key); if (!L) this.parts.set(key, (L = []));
        L.push([geo, _m.clone()]); return this;
    }
    /** add under a parent matrix (sub-assemblies such as a car on a transporter or a band on a stage) */
    addM(key, geo, matrix) {
        this.count++;
        const b = geo.userData.box;
        if (b && this.instanceBoxes) { const m = matrix.clone().multiply(new THREE.Matrix4().makeScale(b[0], b[1], b[2])); let L = this.inst.get(key); if (!L) this.inst.set(key, (L = [])); L.push(m); return this; }
        let L = this.parts.get(key); if (!L) this.parts.set(key, (L = [])); L.push([geo, matrix.clone()]); return this;
    }
    /** materials: { name: Material, __vc, __vcg (vertex-colour matte/gloss), __vci, __vcgi (instance-colour matte/gloss) } */
    build(materials, { castShadow = true, receiveShadow = true } = {}) {
        const group = new THREE.Group(); let tris = 0, draws = 0;
        // 1) merged meshes: string keys per material; number keys folded into the two vertex-colour meshes
        const buckets = new Map();
        for (const [key, list] of this.parts) {
            const b = typeof key === 'number' ? ((key & GLOSS) ? '__vcg' : '__vc') : key;
            let B = buckets.get(b); if (!B) buckets.set(b, (B = [])); for (const it of list) B.push([it[0], it[1], key]);
        }
        for (const [b, list] of buckets) {
            const mat = materials[b]; if (!mat) continue;
            const g = mergeList(list, b === '__vc' || b === '__vcg'); tris += g.userData.tris;
            const mesh = new THREE.Mesh(g, mat); mesh.castShadow = castShadow && !mat.userData.noShadow; mesh.receiveShadow = receiveShadow; mesh.userData.matKey = b;
            group.add(mesh); draws++;
        }
        // 2) instanced unit boxes: string keys per material; number keys into two instance-coloured meshes
        const ib = new Map();
        for (const [key, list] of this.inst) {
            const b = typeof key === 'number' ? ((key & GLOSS) ? '__vcgi' : '__vci') : key;
            let B = ib.get(b); if (!B) ib.set(b, (B = [])); for (const m of list) B.push([m, key]);
        }
        for (const [b, list] of ib) {
            const mat = materials[b]; if (!mat) continue;
            const im = new THREE.InstancedMesh(UNIT_BOX, mat, list.length);
            const colored = b === '__vci' || b === '__vcgi';
            list.forEach(([m, key], i) => { im.setMatrixAt(i, m); if (colored) im.setColorAt(i, _col.setHex(key & 0xffffff)); });
            im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
            im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = receiveShadow;   // sills, panes, rails: too small to matter in the shadow map im.userData.matKey = b;
            group.add(im); tris += list.length * 12; draws++;
        }
        group.userData.tris = tris; group.userData.draws = draws; group.userData.parts = this.count; return group;
    }
}

/** Merge [geometry, matrix, colourKey] triples into one indexed BufferGeometry (with a colour attribute if asked). */
function mergeList(list, withColor) {
    let nv = 0, ni = 0;
    for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = withColor ? new Float32Array(nv * 3) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const N3 = new THREE.Matrix3(), v = new THREE.Vector3(); let vo = 0, io = 0;
    for (const [g, m, key] of list) {
        N3.getNormalMatrix(m); const P = g.attributes.position, Nn = g.attributes.normal, n = P.count;
        if (withColor) _col.setHex(key & 0xffffff);
        for (let i = 0; i < n; i++) {
            const o = (vo + i) * 3;
            v.fromBufferAttribute(P, i).applyMatrix4(m); pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
            v.fromBufferAttribute(Nn, i).applyMatrix3(N3).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
            if (col) { col[o] = _col.r; col[o + 1] = _col.g; col[o + 2] = _col.b; }
        }
        if (g.index) { const I = g.index.array; for (let k = 0; k < I.length; k++) idx[io++] = I[k] + vo; }
        else for (let k = 0; k < n; k++) idx[io++] = k + vo;
        vo += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); out.computeBoundingBox();
    out.userData.tris = io / 3; return out;
}

export function disposeTree(o) {
    o.traverse?.((n) => { if (n.geometry && !n.geometry.userData?.shared) n.geometry.dispose?.(); if (n.isInstancedMesh) n.dispose?.(); });
}

/** Canvas text texture (signs, mastheads). Cached per text + style. */
const _tex = new Map();
export function textTexture(text, { w = 512, h = 128, bg = '#111', fg = '#ffd36a', font = 'bold 72px Georgia, serif', glow = null, border = null } = {}) {
    const key = [text, w, h, bg, fg, font, glow, border].join('|'); if (_tex.has(key)) return _tex.get(key);
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    if (border) { x.strokeStyle = border; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); }
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (glow) { x.shadowColor = glow; x.shadowBlur = 24; }
    x.fillStyle = fg; x.fillText(text, w / 2, h / 2 + 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _tex.set(key, t); return t;
}
