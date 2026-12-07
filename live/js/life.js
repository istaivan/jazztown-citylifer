// life.js — JazzTown CityLifer v3.00. The people and traffic of the city, always in real time whatever the calendar
// speed: decade cars on a right-hand lane graph with traffic lights and following distance, the streetcar on its rails
// (stops, bell), sidewalk walkers who cross at the corners, crowds outside the clubs after dark, and the five-piece band
// on the park bandstand. Everyone restyles when the decade turns (a few rebuilt per frame).
import * as THREE from 'three';
import { GRID, blockCenter } from './sim.js';
import { buildPerson, buildCar, buildTrolley, animatePerson, BASE_Y } from './models.js';
import { CITY_HALF } from './city.js';
import { disposeTree } from './util.js';

const P = GRID.PITCH, LINES = Array.from({ length: GRID.bx + 1 }, (_, i) => -CITY_HALF + i * P), N = LINES.length;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // +x, +z, -x, -z
const LANE = 1.0, WALK = GRID.BLOCK / 2 + 0.38;

export class Life {
    constructor(scene, city, sim) {
        this.scene = scene; this.city = city; this.sim = sim; this.root = new THREE.Group(); this.root.name = 'life'; scene.add(this.root);
        this.cars = []; this.peds = []; this.crowd = []; this.band = []; this.trolleys = []; this.decade = null; this.restyleQ = []; this.seed = 1;
        this.nsGreen = true; this.phaseT = 0; this.talking = null; this.counts = { cars: 26, peds: 60 };
        this.events = [];   // {type:'bell'|'horn', x, z} for sfx
    }
    nextSeed() { this.seed = (this.seed * 1103515245 + 12345) >>> 0; return this.seed; }
    setEra(era) {
        if (this.decade === era.decade) return; const first = this.decade == null; this.decade = era.decade; this.era = era;
        if (first) { this.spawnAll(); return; }
        this.restyleQ = [...this.cars.map((c) => ['car', c]), ...this.peds.map((p) => ['ped', p])];
        for (const t of this.trolleys) { this.root.remove(t.mesh); disposeTree(t.mesh); } this.trolleys = [];
        if (era.trolley) this.spawnTrolleys();
        this.respawnBand();
    }
    spawnAll() {
        for (let i = 0; i < this.counts.cars; i++) this.spawnCar();
        for (let i = 0; i < this.counts.peds; i++) this.spawnPed();
        if (this.era.trolley) this.spawnTrolleys();
        this.respawnBand();
    }
    spawnCar() {
        const mesh = buildCar(this.era, this.nextSeed()); this.root.add(mesh);
        const R = () => this.nextSeed() / 4294967296;
        const c = { mesh, i: Math.floor(R() * N), j: Math.floor(R() * N), dir: Math.floor(R() * 4), t: R() * P * 0.8, v: 0, vmax: this.era.decade < 1930 ? 3.6 + R() : 5 + R() * 2, yaw: 0 };
        this.fixDir(c); this.cars.push(c); this.placeCar(c, true); return c;
    }
    fixDir(c) { for (let k = 0; k < 4; k++) { if (this.canGo(c.i, c.j, c.dir)) return; c.dir = (c.dir + 1) % 4; } }
    canGo(i, j, d) { const ni = i + DIRS[d][0], nj = j + DIRS[d][1]; return ni >= 0 && nj >= 0 && ni < N && nj < N; }
    placeCar(c, snap) {
        const [dx, dz] = DIRS[c.dir], x0 = LINES[c.i], z0 = LINES[c.j];
        const x = x0 + dx * c.t - dz * LANE, z = z0 + dz * c.t + dx * LANE;   // right-hand lane: right of heading (dx,dz) is (-dz,dx)
        c.mesh.position.set(x, 0, z);
        const target = Math.atan2(-dx, -dz);
        if (snap) c.yaw = target; else { let d = target - c.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; c.yaw += d * Math.min(1, 0.25); }
        c.mesh.rotation.y = c.yaw;
    }
    spawnPed() {
        const R = () => this.nextSeed() / 4294967296;
        const mesh = buildPerson(this.era, this.nextSeed()); this.root.add(mesh);
        const p = { mesh, bx: Math.floor(R() * GRID.bx), bz: Math.floor(R() * GRID.bz), edge: Math.floor(R() * 4), s: R(), dir: R() < 0.5 ? 1 : -1, v: 0.9 + R() * 0.5, cross: null, pause: 0 };
        this.peds.push(p); this.placePed(p); return p;
    }
    pedXZ(p) {
        const c = blockCenter(p.bx, p.bz), e = WALK, u = (p.s - 0.5) * 2 * e;
        return p.edge === 0 ? [c.x + u, c.z - e] : p.edge === 1 ? [c.x + e, c.z + u] : p.edge === 2 ? [c.x - u, c.z + e] : [c.x - e, c.z - u];
    }
    placePed(p) {
        let x, z; if (p.cross) { const k = p.cross.k; x = p.cross.x0 + (p.cross.x1 - p.cross.x0) * k; z = p.cross.z0 + (p.cross.z1 - p.cross.z0) * k; } else [x, z] = this.pedXZ(p);
        const px = p.mesh.position.x, pz = p.mesh.position.z; p.mesh.position.set(x, BASE_Y, z);
        if (Math.hypot(x - px, z - pz) > 1e-4) p.mesh.rotation.y = Math.atan2(x - px, z - pz);
    }
    spawnTrolleys() {
        for (let k = 0; k < 2; k++) {
            const mesh = buildTrolley(this.era, 100 + k); this.root.add(mesh);
            this.trolleys.push({ mesh, z: k ? 30 : -50, heading: k ? -1 : 1, wait: 0, v: 0 });
        }
    }
    respawnBand() {
        for (const b of this.band) { this.root.remove(b); disposeTree(b); } this.band = [];
        const bs = this.city.bandstand; if (!bs) return;
        const kit = ['sax', 'trumpet', 'bass', 'drums', 'piano', 'vocal'];
        if (this.era.decade < 1930) kit[1] = 'trumpet', kit[4] = 'clarinet';
        if (this.era.decade >= 1950 && this.era.decade < 1980) kit[1] = 'trombone';
        kit.forEach((inst, i) => {
            const a = Math.PI * 0.15 + i / kit.length * Math.PI * 1.7, r = bs.r * 0.55;
            const m = buildPerson(this.era, 7000 + i * 13 + this.era.decade, { instrument: inst, hat: this.era.decade < 1960 ? (i % 2 ? 'porkpie' : 'fedora') : 'none', cloth: 0x1e1e1e, cloth2: 0x2b2b2b });
            m.position.set(bs.x + Math.cos(a) * r, bs.y, bs.z + Math.sin(a) * r); m.lookAt(bs.x, bs.y, bs.z + bs.r * 3);
            this.root.add(m); this.band.push(m);
        });
    }
    /** rebuild the crowds outside the clubs nearest the camera (night only) */
    refreshCrowds(focus, night) {
        for (const c of this.crowd) { this.root.remove(c); disposeTree(c); } this.crowd = [];
        if (!night) return;
        const clubs = this.city.clubs.slice().sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)).slice(0, 4);
        for (const club of clubs) {
            const n = 3 + (club.id % 3);
            for (let i = 0; i < n; i++) {
                const m = buildPerson(this.era, club.id * 31 + i * 7 + this.era.decade); const a = i / n * Math.PI * 2;
                m.position.set(club.x + Math.cos(a) * 1.1, BASE_Y, club.z + Math.sin(a) * 0.6); m.rotation.y = a + Math.PI;
                m.userData.dance = true; this.root.add(m); this.crowd.push(m);
            }
            const doorman = buildPerson(this.era, club.id * 97, { hat: 'fedora', cloth: 0x111111, female: false });
            doorman.position.set(club.door.x + 0.9, BASE_Y, club.door.z); doorman.rotation.y = club.face === 0 ? 0 : Math.PI; this.root.add(doorman); this.crowd.push(doorman);
        }
        this.crowdFocus = focus.clone();
    }

    update(dt, t, nightK, cam, player) {
        dt = Math.min(dt, 0.1);
        // restyle a few agents per frame after a decade turns
        for (let k = 0; k < 3 && this.restyleQ.length; k++) {
            const [kind, a] = this.restyleQ.shift(); const old = a.mesh;
            a.mesh = kind === 'car' ? buildCar(this.era, this.nextSeed()) : buildPerson(this.era, this.nextSeed());
            a.mesh.position.copy(old.position); a.mesh.rotation.copy(old.rotation); this.root.remove(old); disposeTree(old); this.root.add(a.mesh);
        }
        // traffic-light phase
        this.phaseT += dt; if (this.phaseT > 9) { this.phaseT = 0; this.nsGreen = !this.nsGreen; }
        const lights = this.era.decade >= 1920;
        // cars
        for (const c of this.cars) {
            let stop = false; const [dx, dz] = DIRS[c.dir], ns = c.dir % 2 === 1;
            if (lights && c.t > P - 4.2 && c.t < P - 2.6 && (ns ? !this.nsGreen : this.nsGreen) && this.phaseT > 0.5) stop = true;
            for (const o of this.cars) { if (o === c || o.dir !== c.dir) continue; const ahead = (o.mesh.position.x - c.mesh.position.x) * dx + (o.mesh.position.z - c.mesh.position.z) * dz, side = Math.abs((o.mesh.position.x - c.mesh.position.x) * dz - (o.mesh.position.z - c.mesh.position.z) * dx); if (ahead > 0 && ahead < 3.6 && side < 0.8) { stop = true; break; } }
            if (Math.hypot(player.x - c.mesh.position.x, player.z - c.mesh.position.z) < 2.4 && ((player.x - c.mesh.position.x) * dx + (player.z - c.mesh.position.z) * dz) > 0) { stop = true; if (!c.honked) { c.honked = true; this.events.push({ type: 'horn', x: c.mesh.position.x, z: c.mesh.position.z, old: this.era.decade < 1930 }); } } else c.honked = false;
            c.v += ((stop ? 0 : c.vmax) - c.v) * Math.min(1, dt * (stop ? 6 : 1.5)); c.t += c.v * dt;
            if (c.t >= P) {
                c.t -= P; c.i += dx; c.j += dz;
                const opts = []; for (let d = 0; d < 4; d++) if (d !== (c.dir + 2) % 4 && this.canGo(c.i, c.j, d)) opts.push(d);
                const r = this.nextSeed() / 4294967296; c.dir = opts.length ? (opts.includes(c.dir) && r < 0.6 ? c.dir : opts[Math.floor(r * opts.length) % opts.length]) : (c.dir + 2) % 4;
                c.t = Math.min(c.t, 0.5);
            }
            this.placeCar(c, false);
        }
        // streetcars on the avenue (x = 0): +z on the west track, -z on the east track, stops every other block
        for (const tr of this.trolleys) {
            if (tr.wait > 0) { tr.wait -= dt; tr.v = 0; if (tr.wait <= 0) this.events.push({ type: 'bell', x: tr.mesh.position.x, z: tr.z }); }
            else {
                const tx = tr.heading > 0 ? -LANE : LANE, ahead = (player.z - tr.z) * tr.heading, blocked = Math.abs(player.x - tx) < 1.1 && ahead > 0 && ahead < 4.6;
                if (blocked && !tr.rang) { tr.rang = true; this.events.push({ type: 'bell', x: tx, z: tr.z }); } if (!blocked) tr.rang = false;
                tr.v += ((blocked ? 0 : 4.2) - tr.v) * dt * (blocked ? 5 : 1); tr.z += tr.v * tr.heading * dt;
                for (let bz = 0; bz < GRID.bz; bz += 2) { const sz = blockCenter(0, bz).z; if (Math.abs(tr.z - sz) < 0.15 && tr.lastStop !== bz) { tr.wait = 3.5; tr.lastStop = bz; } }
                if (tr.z > CITY_HALF - 3 && tr.heading > 0) { tr.heading = -1; tr.lastStop = -1; }
                if (tr.z < -CITY_HALF + 3 && tr.heading < 0) { tr.heading = 1; tr.lastStop = -1; }
            }
            tr.mesh.position.set(tr.heading > 0 ? -LANE : LANE, 0, tr.z); tr.mesh.rotation.y = tr.heading > 0 ? Math.PI : 0;
        }
        // walkers
        const far2 = 70 * 70;
        for (const p of this.peds) {
            if (p === this.talking) { animatePerson(p.mesh, t, false); continue; }
            if (p.pause > 0) { p.pause -= dt; animatePerson(p.mesh, t, false); continue; }
            if (p.cross) { p.cross.k += p.v * dt / p.cross.len; if (p.cross.k >= 1) { p.bx = p.cross.bx; p.bz = p.cross.bz; p.edge = p.cross.edge; p.s = p.cross.s; p.cross = null; } }
            else {
                p.s += p.dir * p.v * dt / (WALK * 2);
                if (p.s > 1 || p.s < 0) {
                    const atEnd = p.s > 1; p.s = atEnd ? 1 : 0;
                    const r = this.nextSeed() / 4294967296;
                    if (r < 0.35) this.startCross(p); else { p.edge = (p.edge + (p.dir > 0 ? 1 : 3)) % 4; p.s = p.dir > 0 ? 0 : 1; if (r > 0.92) p.pause = 2 + r * 3; }
                }
            }
            this.placePed(p);
            const d2 = (p.mesh.position.x - cam.x) ** 2 + (p.mesh.position.z - cam.z) ** 2;
            p.mesh.visible = d2 < far2 || cam.y > 40; if (d2 < 45 * 45) animatePerson(p.mesh, t, true);
            const near = d2 < 28 * 28; if (p.mesh.userData.sh !== near) { p.mesh.userData.sh = near; p.mesh.traverse((n) => { if (n.isMesh) n.castShadow = near; }); }
        }
        for (const m of this.crowd) animatePerson(m, t, false, m.userData.dance);
        const playing = (this.sim.hour >= 10 && this.sim.hour <= 23.5) || nightK > 0.3;
        for (const m of this.band) if (playing) animatePerson(m, t, false);
        if (!this.crowdFocus || this.crowdFocus.distanceTo(cam) > 30 || (nightK > 0.5) !== this.crowdNight) { this.crowdNight = nightK > 0.5; this.refreshCrowds(new THREE.Vector3(cam.x, 0, cam.z), this.crowdNight); }
    }
    /** at a corner: carry straight on across the street to the matching corner of the next block (its crosswalk) */
    startCross(p) {
        const m = p.dir > 0 ? DIRS[p.edge] : DIRS[(p.edge + 2) % 4], nbx = p.bx + m[0], nbz = p.bz + m[1];
        if (nbx < 0 || nbz < 0 || nbx >= GRID.bx || nbz >= GRID.bz) { p.dir = -p.dir; return; }
        const s1 = p.dir > 0 ? 0 : 1, [x0, z0] = this.pedXZ(p), [x1, z1] = this.pedXZ({ bx: nbx, bz: nbz, edge: p.edge, s: s1 });
        p.cross = { k: 0, x0, z0, x1, z1, len: Math.max(1, Math.hypot(x1 - x0, z1 - z0)), bx: nbx, bz: nbz, edge: p.edge, s: s1 };
    }
    /** the nearest walker to (x,z) within r */
    nearestPed(x, z, r = 2.2) { let best = null, bd = r; for (const p of this.peds) { const d = Math.hypot(p.mesh.position.x - x, p.mesh.position.z - z); if (d < bd) { bd = d; best = p; } } return best; }
    stats() { let tris = 0, draws = 0; this.root.traverse((n) => { if (n.isMesh && n.visible) { draws++; tris += n.geometry.index ? n.geometry.index.count / 3 : 0; } }); return { cars: this.cars.length, peds: this.peds.length, crowd: this.crowd.length, band: this.band.length, trolleys: this.trolleys.length, draws, tris: Math.round(tris) }; }
}
