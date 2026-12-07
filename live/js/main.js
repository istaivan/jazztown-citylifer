// main.js — JazzTown CityLifer v3.00 (Claude, 2026-12-02). The game: renderer and frame loop, the splash deck with a
// live city behind every page, taking office, walking the streets (third person / first person), the Mayor's map with
// zoning by click and drag, the Treasury, the Clarion pausing the calendar, the music following the sun and the clubs,
// saves, Keys to the City, the finale, and window.JT for the harness, the probes and the promo recorder.
import * as THREE from 'three';
import { CitySim, SPEEDS, VERSION, lotGeom, blockCenter, LANDMARKS, selfCheck as simSelfCheck } from './sim.js';
import { ERAS, eraFor, ZONES } from './eras.js';
import { City, CITY_HALF, RIVER_Z } from './city.js';
import { Life } from './life.js';
import { Sky } from './sky.js';
import { Music, Sfx } from './music.js';
import { UI, SPLASH_DECK, load, save, money } from './ui.js';
import { voiceLine } from './voices.js';
import { buildPerson, animatePerson, setNight, setTrafficPhase, BASE_Y, MATS } from './models.js';
import { DemoMayor, seedShowcase } from './demo.js';
import { TRACKS } from './tracks.js';
import { landmarkAt, GRID } from './sim.js';   // v3.01 (the map camera's roof clearance)
import { FLOOR } from './models.js';

// v3.01 the Mayor's map camera: MAP_PITCH0 is v3.00's fixed view (height mapH, set back 0.62 mapH), so every demo and
// save frames the city exactly as before until the player tilts it.
const MAP_PITCH0 = Math.atan2(1, 0.62), MAP_PITCH_MIN = 0.22, MAP_PITCH_MAX = 1.48, MAP_DIST_K = Math.hypot(1, 0.62);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const params = new URLSearchParams(location.search);
const PROBE = params.has('probe') || params.has('mute') || !!window.JT_PROBE || navigator.webdriver === true;
let frameErrs = 0; const errLog = [];
window.addEventListener('error', (e) => { frameErrs++; errLog.push(String(e.message || e.error)); });
window.addEventListener('unhandledrejection', (e) => { frameErrs++; errLog.push('promise: ' + String(e.reason)); });

class Game {
    constructor() {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: PROBE });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); this.renderer.setSize(innerWidth, innerHeight);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
        this.quality = load('jazztown.v3.quality', { shadows: true });
        this.renderer.shadowMap.enabled = this.quality.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.domElement.className = 'view'; document.getElementById('app').prepend(this.renderer.domElement);
        this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000);
        this.sim = new CitySim(1910); this.music = new Music({ muted: PROBE }); this.sfx = new Sfx({ muted: PROBE });
        this.sky = new Sky(this.scene, this.renderer); this.city = new City(this.scene, this.sim); this.life = new Life(this.scene, this.city, this.sim);
        const park = blockCenter(LANDMARKS.park.bx, LANDMARKS.park.bz); this.sky.setParkCenter(park.x, park.z);
        this.state = 'splash'; this.mode = 'walk'; this.firstPerson = false; this.tool = null; this.hoverLot = -1; this.speedIdx = 4; this.paused = false;
        this.player = new THREE.Vector3(-2.6, BASE_Y, -2); this.playerYaw = Math.PI; this.camYaw = Math.PI; this.camPitch = 0.28; this.camDist = 4.2;
        this.mapTarget = new THREE.Vector3(0, 0, 0); this.mapH = 70; this.mapYaw = 0.6; this.keys = {}; this.t = 0; this.vHour = 16.5; this.fps = 60; this.night = 0;
        this.mapPitch = MAP_PITCH0; this.mapLift = 0;   // v3.01: the map view tilts too (Total War style), from the rooftops to straight down
        this.demo = null; this.demoCam = null; this.pageT = 0; this.autoPage = true; this.talking = null; this.talkT = 0; this.nearClub = null;
        this.ui = new UI(this);
        this.wire(); this.bindInput(); this.makeAvatar();
        // the attract city: a showcase town fast-forwarded into the late 1920s behind the title deck
        seedShowcase(this.sim, 1928);
        this.city.update(0, 0, 0, true); this.life.setEra(this.sim.era); this.life.respawnBand();
        this.music.setMode('title', true);
        this.ui.showDeck(true); this.ui.renderPage(0); this.ui.showPlayHud(false);
        this.last = performance.now(); requestAnimationFrame((t) => this.frame(t));
        addEventListener('resize', () => { this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); });
    }
    wire() {
        this.sim.on('event', (ev) => { if (this.state !== 'play') return; this.paperEvent = ev; this.ui.showPaper(ev, this.sim); this.sfx.play('paper'); this.paperT = 0; this.papers = (this.papers || 0) + 1; });
        this.sim.on('era', (era) => { this.life.setEra(era); this.makeAvatar(); if (this.state === 'play') { this.ui.toast(`The <b>${era.decade}s</b> arrive: ${era.label}`); this.sfx.play('decade'); } });
        this.sim.on('month', () => { if (this.state !== 'play') return; this.ui.checkKeys(this.sim, this.sfx); if (this.sim.monthOfYear === 0) this.saveGame(true); });
        this.sim.on('century', () => { if (this.state === 'play') this.finale(); });
        this.sim.on('lot', (id, why) => { if (why === 'built' && this.state === 'play' && this.sim.lots[id].f >= 12 && (this.speedOverride || SPEEDS[this.speedIdx]) <= SPEEDS[8])   /* v3.01: the effective speed (the demo dash's override too) */ this.ui.toast(`A ${this.sim.lots[id].f}-storey tower tops out`); });
    }
    makeAvatar() {
        if (this.avatar) this.scene.remove(this.avatar);
        this.avatar = buildPerson(this.sim.era, 1910, { female: false, hat: this.sim.era.decade < 1960 ? 'fedora' : 'none', cloth: 0x1e1e2a, cloth2: 0x2a2a38 });
        this.avatar.position.copy(this.player); this.scene.add(this.avatar); this.avatar.visible = this.state === 'play' && this.mode === 'walk' && !this.firstPerson;
    }

    // ── state changes ─────────────────────────────────────────────────────────────────────────────────────────────
    takeOffice(cont = false) {
        this.music.unlock(); this.ui.fade(true);
        setTimeout(() => {
            if (cont && this.loadGame(true)) this.ui.toast('Welcome back, Mayor.'); else { this.sim.reset((Math.random() * 1e9) >>> 0 || 1910); this.player.set(-2.6, BASE_Y, -2); }
            this.state = 'play'; this.mode = 'walk'; this.speedIdx = 4; this.paused = false; this.demoCam = null; this.vHour = this.sim.hour;
            this.mapPitch = MAP_PITCH0; this.mapH = 70; this.mapLift = 0;   // v3.01: every term starts with v3.00's map framing (a demo's tilt never carries over)
            this.city.update(0, 0, 0, true); this.life.setEra(this.sim.era); this.makeAvatar();
            this.ui.showDeck(false); this.ui.showPlayHud(true); this.ui.showToolbar(false); this.city.setOverlay(false);
            this.music.setMode(this.night > 0.55 ? 'night' : 'day', true);
            this.ui.fade(false); if (!cont) this.ui.toast('You are the Mayor of JazzTown. <b>B</b> for the map, <b>E</b> to talk, <b>H</b> for help.', '', 6000);
        }, 650);
    }
    toTitle() {
        this.ui.showPause(false); this.ui.showFinale(false); this.ui.hidePaper(); this.ui.toggleBudget(false); this.ui.showToolbar(false); this.city.setOverlay(false);
        this.state = 'splash'; this.demo = null; this.ui.showPlayHud(false); this.ui.showDeck(true); this.gotoPage(0); this.music.setMode('title', true);
        if (this.avatar) this.avatar.visible = false;
    }
    gotoPage(i) {
        const n = SPLASH_DECK.length; i = ((i % n) + n) % n; this.ui.renderPage(i); this.pageT = 0; this.demoCam = SPLASH_DECK[i].demo; this.demoStart = this.t; this.city.setOverlay(this.demoCam === 'map');
        if (this.demoCam !== 'decades' && this.city.previewDecade) { this.city.previewDecade = null; this.city.rebuildAll(); this.life.setEra(this.sim.era); }
    }
    finale() { this.paused = true; this.ui.showFinale(true, this.sim); this.state = 'finale'; }
    setTool(t) { this.tool = this.tool === t ? null : t; this.ui.renderToolbar(); this.sfx.play('click'); }
    setMode(m) {
        if (m === this.mode) return; this.mode = m; this.city.setOverlay(m === 'map'); this.ui.showToolbar(m === 'map');
        if (m === 'map') { this.mapTarget.set(this.player.x, 0, this.player.z); this.mapYaw = this.camYaw; if (!this.tool) this.tool = 'R'; this.ui.renderToolbar(); }
        else { this.ui.toggleBudget(false); }
        this.avatar.visible = m === 'walk' && !this.firstPerson; this.sfx.play('click');
    }
    speedLabel() { const s = this.speedOverride || SPEEDS[this.speedIdx]; return this.paused || s === 0 ? 'PAUSED' : s < 1 ? `1/${Math.round(1 / s)}x` : `${s}x`; }
    setSpeed(i) { this.speedIdx = Math.max(1, Math.min(SPEEDS.length - 1, i)); this.paused = false; this.speedOverride = 0; }
    action(a, arg) {
        if (a === 'budget') this.ui.toggleBudget();
        else if (a === 'slower') this.setSpeed(this.speedIdx - 1); else if (a === 'faster') this.setSpeed(this.speedIdx + 1);
        else if (a.startsWith('pause:')) {
            const k = a.slice(6);
            if (k === 'resume') this.togglePause(false);
            else if (k === 'save') { this.saveGame(); this.ui.toast('City saved.'); }
            else if (k === 'load') { if (this.loadGame()) { this.ui.toast('City loaded.'); this.togglePause(false); } else this.ui.toast('No saved city.'); }
            else if (k === 'budget') { this.togglePause(false); this.ui.toggleBudget(true); }
            else if (k === 'help') { this.ui.showPause(false); this.helpFromPlay = true; this.ui.showDeck(true); this.state = 'splash'; this.gotoPage(3); }
            else if (k === 'quality') { this.quality.shadows = !this.quality.shadows; save('jazztown.v3.quality', this.quality); this.renderer.shadowMap.enabled = this.quality.shadows; this.scene.traverse((n) => { if (n.material) n.material.needsUpdate = true; }); this.ui.showPause(true); }
            else if (k === 'retire') { this.ui.showPause(false); this.finale(); }
            else if (k === 'title') { this.saveGame(true); this.toTitle(); }
        } else if (a.startsWith('finale:')) {
            if (a === 'finale:sign') this.ui.signHall(arg, this.sim); this.ui.showFinale(false); localStorage.removeItem?.('jazztown.v3.save'); this.toTitle(); this.gotoPage(13);
        }
    }
    togglePause(on = !this.ui.pauseOpen()) { this.ui.showPause(on); this.pausedByMenu = on; }

    // ── saves ─────────────────────────────────────────────────────────────────────────────────────────────────────
    saveGame(quiet) { save('jazztown.v3.save', { sim: this.sim.toJSON(), player: [this.player.x, this.player.z], when: Date.now() }); if (!quiet) this.sfx.play('cash'); }
    loadGame() { const o = load('jazztown.v3.save', null); if (!o || !this.sim.load(o.sim)) return false; if (o.player) this.player.set(o.player[0], BASE_Y, o.player[1]); this.city.rebuildAll(); this.life.setEra(this.sim.era); return true; }
    savedSummary() { const o = load('jazztown.v3.save', null); if (!o?.sim) return ''; const y = 1910 + Math.floor(o.sim.month / 12); return `${y}, ${Math.round(o.sim.lots.filter((l) => l[0] === 'R').reduce((a, l) => a + l[1], 0) * o.sim.perFloorR * 0.9).toLocaleString('en-US')} souls`; }

    // ── input ─────────────────────────────────────────────────────────────────────────────────────────────────────
    bindInput() {
        const el = this.renderer.domElement;
        addEventListener('keydown', (e) => {
            if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'range') { if (e.key === 'Enter') this.action('finale:sign', document.activeElement.value); return; }
            this.music.unlock(); this.keys[e.code] = true; const k = e.code;
            if (k === 'F11' && !window.jtDesktop) { e.preventDefault(); if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); return; }
            if (k === 'KeyM') { document.getElementById('music-mute').click(); return; }
            if (k === 'KeyN') { if (e.shiftKey) document.getElementById('music-shuffle').click(); else this.music.next(); return; }
            if (this.state === 'splash') {
                if (k === 'ArrowRight' || k === 'KeyD') { this.autoPage = false; this.gotoPage(this.ui.deckIdx + 1); }
                else if (k === 'ArrowLeft' || k === 'KeyA') { this.autoPage = false; this.gotoPage(this.ui.deckIdx - 1); }
                else if (k === 'Space' || k === 'Enter') { e.preventDefault(); if (this.helpFromPlay) { this.helpFromPlay = false; this.resumeFromHelp(); } else this.takeOffice(false); }
                else if (k === 'KeyC' && this.savedSummary()) this.takeOffice(true);
                else if (k === 'Escape' && this.helpFromPlay) { this.helpFromPlay = false; this.resumeFromHelp(); }
                return;
            }
            if (this.state === 'finale') return;
            if (this.ui.paperOpen()) { if (k === 'Space' || k === 'Enter' || k === 'Escape') { e.preventDefault(); this.foldPaper(); } return; }
            if (k === 'Escape') { if (!document.getElementById('panel-budget').classList.contains('hidden')) this.ui.toggleBudget(false); else this.togglePause(); return; }
            if (this.ui.pauseOpen()) return;
            if (k === 'KeyB') this.setMode(this.mode === 'map' ? 'walk' : 'map');
            else if (k === 'KeyV' && this.mode === 'walk') { this.firstPerson = !this.firstPerson; this.avatar.visible = !this.firstPerson; }
            else if (k === 'KeyE' && this.mode === 'walk') this.talk();
            else if (k === 'KeyT') this.ui.toggleBudget();
            else if (k === 'KeyH') { this.helpFromPlay = true; this.ui.showDeck(true); this.state = 'splash'; this.gotoPage(3); }
            else if (k === 'KeyP' || k === 'Space') { e.preventDefault(); this.paused = !this.paused; }
            else if (k === 'Comma') this.setSpeed(this.speedIdx - 1); else if (k === 'Period') this.setSpeed(this.speedIdx + 1);
            else if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit0', 'KeyL'].includes(k)) { const t = { Digit1: 'R', Digit2: 'C', Digit3: 'I', Digit4: 'J', Digit0: 'X', KeyL: 'L' }[k]; if (this.mode !== 'map') this.setMode('map'); this.tool = t; this.ui.renderToolbar(); }
        });
        addEventListener('keyup', (e) => { this.keys[e.code] = false; });
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        // v3.01 the mouse, Total War style: HOLD a button and move the mouse. The WHEEL button turns and tilts the view
        // (ALT + any button too); on the map the RIGHT button grabs the city and slides it (SHIFT/CTRL + any button too,
        // or the left button when no zone tool is picked) and the LEFT button paints the chosen zone; on foot every
        // button turns and tilts the camera around the Mayor. No browser autoscroll on the wheel button.
        el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
        el.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
        el.addEventListener('pointerdown', (e) => {
            this.music.unlock(); this.drag = { b: e.button, x: e.clientX, y: e.clientY, kind: null, moved: 0 };
            if (this.state === 'splash') { if (e.button === 0 && SPLASH_DECK[this.ui.deckIdx].id === 'title') this.takeOffice(false); return; }
            if (this.ui.paperOpen()) { this.foldPaper(); return; }
            if (e.button === 1) e.preventDefault();
            const kind = this.dragKind(e); this.drag.kind = kind; if (!kind) return;
            try { el.setPointerCapture(e.pointerId); } catch (_) { /* the window listeners still see the drag */ }
            if (kind === 'pan') { this.drag.grab = this.groundAt(e.clientX, e.clientY); el.style.cursor = 'grabbing'; }
            else if (kind === 'turn') el.style.cursor = 'move';
            else if (kind === 'paint') { this.painting = true; this.paintAt(e.clientX, e.clientY); }
        });
        const endDrag = () => { this.drag = null; this.painting = false; this.lastPainted = -1; el.style.cursor = ''; };
        addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag); addEventListener('blur', endDrag);
        addEventListener('pointermove', (e) => {
            this.mouse = { x: e.clientX, y: e.clientY };
            const d = this.drag;
            if (d && (d.kind === 'turn' || d.kind === 'pan')) {
                const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
                if (d.kind === 'turn') this.turnView(dx, dy); else this.panView(e.clientX, e.clientY, dx, dy);
            }
            if (this.mode === 'map' && this.state === 'play') { this.hoverLot = this.pickLot(e.clientX, e.clientY); this.city.setHover(this.hoverLot); if (this.painting) this.paintAt(e.clientX, e.clientY); }
        });
        el.addEventListener('wheel', (e) => { if (this.state !== 'play') return; if (this.mode === 'map') { this.mapH = clamp(this.mapH * (1 + Math.sign(e.deltaY) * 0.1), 8, 160); if (!this.demoView) this.placeMapCamera(); } else this.camDist = Math.max(1.8, Math.min(12, this.camDist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
    }
    /** What a held mouse button does (v3.01): 'turn', 'pan', 'paint' or nothing. */
    dragKind(e) {
        if (this.state !== 'play') return null;
        if (this.mode !== 'map') return 'turn';
        if (e.button === 1 || e.altKey) return 'turn';
        if (e.button === 2 || e.shiftKey || e.ctrlKey || (e.button === 0 && !this.tool)) return 'pan';
        return e.button === 0 ? 'paint' : null;
    }
    /** Turn (dx) and tilt (dy) the view: mouse right turns right, mouse up looks up toward the skyline. */
    turnView(dx, dy) {
        if (this.mode === 'map') { this.mapYaw -= dx * 0.005; this.mapPitch = clamp(this.mapPitch + dy * 0.004, MAP_PITCH_MIN, MAP_PITCH_MAX); this.placeMapCamera(); }
        else { this.camYaw -= dx * 0.005; this.camPitch = clamp(this.camPitch + dy * 0.004, -0.3, 1.1); }
    }
    /** Slide the map: the street grabbed at mouse-down stays under the cursor. Near the horizon (no ground under the
     *  cursor) the slide falls back to screen distance scaled by the zoom. */
    panView(sx, sy, dx, dy) {
        if (this.mode !== 'map') return;
        const g0 = this.drag && this.drag.grab, g1 = g0 && this.groundAt(sx, sy);
        if (g0 && g1) { this.mapTarget.x += g0.x - g1.x; this.mapTarget.z += g0.z - g1.z; }
        else { const k = this.mapH * 0.0028, c = Math.cos(this.mapYaw), s = Math.sin(this.mapYaw); this.mapTarget.x += (-c * dx - s * dy) * k; this.mapTarget.z += (s * dx - c * dy) * k; }
        this.clampMapTarget(); this.placeMapCamera();
    }
    /** The point on the street under a screen position, or null near the horizon. */
    groundAt(sx, sy) {
        const ray = new THREE.Raycaster(), v = new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1); ray.setFromCamera(v, this.camera);
        const t = (BASE_Y - ray.ray.origin.y) / ray.ray.direction.y; if (!(t > 0) || t > Math.max(240, this.mapH * 8)) return null;
        return ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
    }
    clampMapTarget() { this.mapTarget.x = clamp(this.mapTarget.x, -CITY_HALF - 10, CITY_HALF + 10); this.mapTarget.z = clamp(this.mapTarget.z, -CITY_HALF - 10, RIVER_Z + 20); }
    /** How high the map camera must stay over the roofs (and City Hall's dome, the station tower) at x,z. */
    roofClear(x, z) {
        let top = 2.4;
        for (const [ox, oz] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) {
            const px = x + ox, pz = z + oz, id = this.city.lotAt(px, pz);
            if (id >= 0) { const L = this.sim.lots[id]; top = Math.max(top, BASE_Y + Math.max(L.f || 0, L.c >= 0 ? L.t || 0 : 0) * FLOOR * 1.25 + 3.5); continue; }
            const bx = Math.floor((px + CITY_HALF) / GRID.PITCH), bz = Math.floor((pz + CITY_HALF) / GRID.PITCH);
            if (bx >= 0 && bz >= 0 && bx < GRID.bx && bz < GRID.bz && landmarkAt(bx, bz)) top = Math.max(top, 24);
        }
        return top;
    }
    /** Place the map camera from target, turn, tilt and zoom. It rises at once over a tall roof and settles back
     *  gently (dt given: the frame; no dt: a mouse event, which only ever rises). */
    placeMapCamera(dt) {
        const T = this.mapTarget, dist = this.mapH * MAP_DIST_K, back = dist * Math.cos(this.mapPitch), y0 = dist * Math.sin(this.mapPitch);
        const x = T.x + Math.sin(this.mapYaw) * back, z = T.z + Math.cos(this.mapYaw) * back, need = Math.max(0, this.roofClear(x, z) - y0);
        if (need >= this.mapLift) this.mapLift = need; else if (dt) this.mapLift += (need - this.mapLift) * Math.min(1, dt * 2.5);
        this.camera.position.set(x, y0 + this.mapLift, z); this.camera.lookAt(T.x, 0, T.z); this.camera.updateMatrixWorld();
    }
    resumeFromHelp() { this.ui.showDeck(false); this.state = 'play'; this.demoCam = null; this.city.setOverlay(this.mode === 'map'); this.city.previewDecade = null; this.city.rebuildAll(); this.music.setMode(this.night > 0.55 ? 'night' : 'day', true); }
    foldPaper() { this.ui.hidePaper(); this.paperEvent = null; this.sfx.play('click'); }
    pickLot(sx, sy) {
        const ray = new THREE.Raycaster(), v = new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1); ray.setFromCamera(v, this.camera);
        const t = (BASE_Y - ray.ray.origin.y) / ray.ray.direction.y; if (!(t > 0)) return -1;
        const p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t); return this.city.lotAt(p.x, p.z);
    }
    paintAt(sx, sy) { const id = this.pickLot(sx, sy); if (id < 0 || id === this.lastPainted) return; this.lastPainted = id; this.applyTool(id); }
    applyTool(id) {
        const s = this.sim;
        if (this.tool === 'L') { const r = s.protect(id); if (r.ok) { this.ui.toast(r.keep ? 'Protected as a landmark: it will keep its decade.' : 'Landmark protection lifted.'); this.sfx.play('paint'); } else this.sfx.play('deny'); return; }
        const z = this.tool === 'X' ? null : this.tool; const r = s.zone(id, z);
        if (r.ok) { this.sfx.play(z ? 'paint' : 'click'); if (r.cost) this.ui.toast(`${ZONES[z].name}: ${money(r.cost)}`, '', 1400); }
        else if (r.why === 'funds') { this.sfx.play('deny'); this.ui.toast(`The treasury cannot cover ${money(r.cost)}.`); }
        else if (r.why === 'protected') { this.sfx.play('deny'); this.ui.toast('That building is a protected landmark (L to lift).'); }
    }
    talk() {
        const p = this.life.nearestPed(this.player.x, this.player.z, 2.4); if (!p) { this.ui.toast('Nobody close enough to talk to.', '', 1500); return; }
        const club = this.city.nearestClub(this.player.x, this.player.z), con = this.sim.lots.some((L) => L.c >= 0);
        const line = voiceLine(this.sim, p.mesh.userData.phase * 1e6 | 0, { club: club && club.d < 40 ? club.club.name : null, construction: con && Math.random() < 0.3 });
        this.life.talking = p; this.talking = { p, line }; this.talkT = 5.5; this.sim.recordTalk(); this.sfx.play('talk');
        p.mesh.rotation.y = Math.atan2(this.player.x - p.mesh.position.x, this.player.z - p.mesh.position.z);
        this.ui.talk(line, -1000, -1000);
    }
    whereText() {
        const p = this.player, id = this.city.lotAt(p.x, p.z), bx = Math.floor((p.x + CITY_HALF) / 18), bz = Math.floor((p.z + CITY_HALF) / 18);
        let place = 'JazzTown';
        for (const L of Object.values(LANDMARKS)) if (L.bx === bx && L.bz === bz) place = L.name;
        if (Math.abs(p.x) < 2.2) place = 'The Avenue'; else if (Math.abs(p.z) < 2.2) place = 'Main Street'; else if (p.z > RIVER_Z - 4) place = 'The Levee';
        if (this.nearClub) place = `outside ${this.nearClub.name}`;
        return `${place}<small>${this.sim.era.label} · ${this.sim.prohibition ? 'Prohibition · ' : ''}${this.night > 0.55 ? 'after dark' : 'daytime'}</small>`;
    }
    lotGeom(i) { return lotGeom(i); }
    playerPos() { return this.mode === 'map' ? this.mapTarget : this.player; }

    // ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────
    frame(now) {
        requestAnimationFrame((t) => this.frame(t));
        const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now; this.t += dt; this.fps += ((dt > 0 ? 1 / dt : 60) - this.fps) * 0.05;
        try { this.step(dt, now); } catch (e) { frameErrs++; errLog.push(String(e && e.stack || e)); }
        this.renderer.shadowMap.autoUpdate = false; if ((this._sf = (this._sf || 0) + 1) % 2 === 0) this.renderer.shadowMap.needsUpdate = true;
        this.renderer.render(this.scene, this.camera);
    }
    step(dt, now) {
        const sim = this.sim, playing = this.state === 'play', menu = this.ui.pauseOpen() || this.ui.paperOpen() || this.state === 'finale';
        if (this.demo) this.demo.update(dt);
        // the calendar
        const speed = this.speedOverride || SPEEDS[this.speedIdx];
        if (playing && !this.paused && !menu) sim.update(dt, speed);
        if (this.ui.paperOpen() && this.demo) { this.paperT += dt; if (this.paperT > 3.2 * this.demo.k) this.foldPaper(); }
        // the visible hour: locked to the calendar up to 16x, its own clock beyond (no strobing days)
        if (this.state === 'splash') { this.vHour = (this.vHour + dt * 24 / 50) % 24; if (this.demoCam === 'club') this.vHour = 22.5; if (this.demoCam === 'river') this.vHour = 18.4; }
        else if (speed <= 16 || this.paused) this.vHour = sim.hour; else this.vHour = (this.vHour + dt * 3.2) % 24;
        const era = sim.era;
        const focus = this.state === 'play' ? (this.mode === 'map' ? this.mapTarget : this.player) : (this.demoFocus || new THREE.Vector3());
        const n = this.sky.update(this.vHour, this.t, focus, era); this.night = n;
        setNight(n, this.t, era.neon || 1); setTrafficPhase(this.life.nsGreen);
        this.city.update(dt, this.t, n, false);
        if (playing) { if (this.demoView) this.splashCam(dt, this.demoView); else this.controls(dt); } else if (this.state === 'splash') this.splashCam(dt);
        this.life.update(dt, this.t, n, this.camera.position, this.player);
        for (const e of this.life.events.splice(0)) { if (Math.hypot(e.x - this.camera.position.x, e.z - this.camera.position.z) < 28) this.sfx.play(e.type === 'bell' ? 'bell' : e.old ? 'horn_old' : 'horn'); }
        // clubs at night and the music
        this.nearClub = null;
        if (playing && this.mode === 'walk' && n > 0.55) { const c = this.city.nearestClub(this.player.x, this.player.z); if (c && c.d < 7) { this.nearClub = c.club; if (!this.wasNear || this.wasNear !== c.club.id) { this.wasNear = c.club.id; this.sim.recordClub(c.club.id); this.ui.toast(`♪ ${c.club.name} — the late set is on`, '', 2400); } } else this.wasNear = null; }
        if (playing) this.music.setMode(this.nearClub ? 'club' : n > 0.55 ? 'night' : 'day');
        // talk bubble follows the speaker
        if (this.talking) { this.talkT -= dt; const p = this.talking.p.mesh.position.clone(); p.y += 1.45; const v = p.project(this.camera); const on = v.z < 1 && this.talkT > 0; this.ui.movetalk((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, on); if (this.talkT <= 0) { this.talking = null; this.life.talking = null; this.ui.talk(null); } else if (this.ui._lastTalk !== this.talking) { this.ui._lastTalk = this.talking; this.ui.talk(this.talking.line, (v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight); } }
        if (playing) {
            const near = this.mode === 'walk' && this.life.nearestPed(this.player.x, this.player.z, 2.4);
            this.ui.prompt(this.mode === 'map' ? null : near && !this.talking ? '<b>E</b> talk' : null);
            this.ui.hud(now);
        } else this.ui.prompt(null);
        // splash auto-advance (attract)
        if (this.state === 'splash') { this.pageT += dt; const P = SPLASH_DECK[this.ui.deckIdx]; if (this.autoPage && !this.helpFromPlay && this.pageT > (P.id === 'title' ? 14 : P.tut ? 12 : 10)) this.gotoPage(this.ui.deckIdx + 1); }
    }
    controls(dt) {
        const K = this.keys, run = K.ShiftLeft || K.ShiftRight;
        if (this.mode === 'walk') {
            if (K.KeyQ) this.camYaw += dt * 1.8; if (K.KeyR) this.camYaw -= dt * 1.8;   // E is talk on foot
            let f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0), s = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
            if (this.autoWalk) {   // the demo mayor walks to a point: steer the camera there, then walk forward
                const dx = this.autoWalk.x - this.player.x, dz = this.autoWalk.z - this.player.z;
                if (Math.hypot(dx, dz) < 0.6) this.autoWalk = null;
                else { let dd = Math.atan2(-dx, -dz) - this.camYaw; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2; this.camYaw += dd * Math.min(1, dt * 3); f = 1; s = 0; }
            }
            const moving = f !== 0 || s !== 0;
            if (moving) {
                // forward is where the camera looks; right = forward x up
                const sp = (run || this.autoWalk ? 4.2 : 2.2) * dt, fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
                let x = this.player.x + (fx * f + rx * s) * sp, z = this.player.z + (fz * f + rz * s) * sp;
                [x, z] = this.city.collide(x, z, 0.3); this.player.x = x; this.player.z = z;
                this.playerYaw = Math.atan2(fx * f + rx * s, fz * f + rz * s);
            }
            this.player.y = Math.abs(this.player.x) < 3 && this.player.z > RIVER_Z - 1 ? 0.32 : (this.city.lotAt(this.player.x, this.player.z) >= 0 || this.onPad() ? BASE_Y : 0);
            this.avatar.position.copy(this.player); this.avatar.rotation.y = this.playerYaw; animatePerson(this.avatar, this.t, moving);
            if (this.firstPerson) { this.camera.position.set(this.player.x, this.player.y + 1.02, this.player.z); this.camera.rotation.set(0, 0, 0); this.camera.rotation.order = 'YXZ'; this.camera.rotation.y = this.camYaw; this.camera.rotation.x = -this.camPitch * 0.6 + 0.12; }
            else {
                let dist = this.camDist;
                for (let k = 0.25; k <= 1.001; k += 0.125) { const r2 = this.camDist * k * Math.cos(this.camPitch), cx = this.player.x + Math.sin(this.camYaw) * r2, cz = this.player.z + Math.cos(this.camYaw) * r2; if (this.city.colliders.some((b) => cx > b.x0 - 0.2 && cx < b.x1 + 0.2 && cz > b.z0 - 0.2 && cz < b.z1 + 0.2)) { dist = Math.max(1.2, this.camDist * (k - 0.125)); break; } }
                const h = dist * Math.sin(this.camPitch) + 1.1, r = dist * Math.cos(this.camPitch);
                this.camera.position.set(this.player.x + Math.sin(this.camYaw) * r, this.player.y + h, this.player.z + Math.cos(this.camYaw) * r);
                this.camera.lookAt(this.player.x, this.player.y + 0.95, this.player.z);
            }
        } else {
            if (K.KeyQ) this.mapYaw += dt * 1.4; if (K.KeyE) this.mapYaw -= dt * 1.4;
            // v3.01 tilt keys, Medieval II's "rotate up / down": R looks up toward the skyline, F looks down on the lots
            if (K.KeyR) this.mapPitch = clamp(this.mapPitch - dt * 0.9, MAP_PITCH_MIN, MAP_PITCH_MAX); if (K.KeyF) this.mapPitch = clamp(this.mapPitch + dt * 0.9, MAP_PITCH_MIN, MAP_PITCH_MAX);
            const f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0), s = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0), sp = this.mapH * 0.9 * dt;
            this.mapTarget.x += (-Math.sin(this.mapYaw) * f + Math.cos(this.mapYaw) * s) * sp; this.mapTarget.z += (-Math.cos(this.mapYaw) * f - Math.sin(this.mapYaw) * s) * sp;
            this.clampMapTarget();
            this.placeMapCamera(dt);   // v3.00's fixed view is MAP_PITCH0 (height mapH, set back 0.62 mapH)
        }
    }
    onPad() { const x = this.player.x, z = this.player.z, P = 18, lx = ((x + CITY_HALF) % P + P) % P, lz = ((z + CITY_HALF) % P + P) % P; return lx > 2 && lx < 16 && lz > 2 && lz < 16 && Math.abs(x) < CITY_HALF && Math.abs(z) < CITY_HALF; }
    /** live demonstrations behind the splash pages */
    splashCam(dt, mode = this.demoCam || 'orbit') {
        const t = this.t - (this.demoStart || 0), cam = this.camera;
        this.avatar.visible = false;
        if (mode === 'orbit' || mode === 'skyline') { const r = mode === 'orbit' ? 95 : 70, h = mode === 'orbit' ? 48 : 26, a = this.t * 0.05; cam.position.set(Math.cos(a) * r, h, Math.sin(a) * r); cam.lookAt(0, mode === 'orbit' ? 4 : 10, 0); this.demoFocus = new THREE.Vector3(); }
        else if (mode === 'river') { const a = Math.sin(this.t * 0.05) * 0.25; cam.position.set(Math.sin(a) * 40, 6, RIVER_Z + 55); cam.lookAt(0, 9, 0); this.demoFocus = new THREE.Vector3(0, 0, 40); }
        else if (mode === 'street') { const p = this.life.peds[0]; if (p) { const m = p.mesh.position, yaw = p.mesh.rotation.y; cam.position.set(m.x - Math.sin(yaw) * 3.4, 2.0, m.z - Math.cos(yaw) * 3.4); cam.lookAt(m.x, 0.9, m.z); this.demoFocus = m.clone(); } }
        else if (mode === 'map') { const a = this.t * 0.06; if (!this.city.overlay.visible) this.city.setOverlay(true); cam.position.set(Math.cos(a) * 55, 62, Math.sin(a) * 55); cam.lookAt(0, 0, 0); this.demoFocus = new THREE.Vector3(); }
        else if (mode === 'treasury') { const z = -60 + ((t * 4) % 120); cam.position.set(9, 5.5, z); cam.lookAt(0, 3, z + 12); this.demoFocus = new THREE.Vector3(0, 0, z); }
        else if (mode === 'club') { const c = this.city.clubs[0]; if (c) { const a = Math.sin(this.t * 0.2) * 0.5, fz = c.face === 0 ? 1 : -1; cam.position.set(c.x + Math.sin(a) * 2.5, 1.7, c.z + fz * 3.6); cam.lookAt(c.x, 1.5, c.z - fz * 1.2); this.demoFocus = new THREE.Vector3(c.x, 0, c.z); } }
        else if (mode === 'decades') {
            const i = Math.floor(t / 4.5) % ERAS.length, d = ERAS[i].decade; if (this.city.previewDecade !== d) { this.city.previewDecade = d; this.city.rebuildAll(); this.life.setEra(ERAS[i]); this.ui.toast(`${d}s · ${ERAS[i].label}`, '', 2200); }
            const a = this.t * 0.07; cam.position.set(Math.cos(a) * 46, 20, Math.sin(a) * 46); cam.lookAt(0, 6, 0); this.demoFocus = new THREE.Vector3();
        }
    }
    stats() { const l = this.life.stats(); return { tris: this.city.tris, draws: this.city.draws, rebuilds: this.city.rebuilds, buildMs: this.city.buildMs, peds: l.peds, cars: l.cars }; }
}

const game = new Game();
window.jtGame = game;
// ── the harness API (read-mostly; the recorder and the smoke drive the game through these) ──────────────────────────
window.JT = {
    version: VERSION,
    getDebugState() {
        const g = game, s = g.sim, l = g.life.stats();
        return { version: VERSION, state: g.state, mode: g.mode, page: SPLASH_DECK[g.ui.deckIdx]?.id, year: s.year, month: +s.month.toFixed(3), date: s.dateString(), pop: Math.round(s.pop), money: Math.round(s.money), stars: s.stars, jazz: +s.jazz.toFixed(1), happiness: +s.happiness.toFixed(1),
            era: s.era.label, decade: s.era.decade, speed: SPEEDS[g.speedIdx], paused: g.paused, night: +g.night.toFixed(2), fps: Math.round(g.fps), frameErrs, errors: errLog.slice(-5),
            city: { tris: g.city.tris, draws: g.city.draws, rebuilds: g.city.rebuilds, pending: g.city.pending, clubs: g.city.clubs.length, colliders: g.city.colliders.length, buildMs: +g.city.buildMs.toFixed(1) },
            life: l, music: { current: g.music.current?.title, pool: g.music.pool, starts: g.music.log.length, errors: g.music.errors || 0, tracks: TRACKS.length },
            zoned: s.lots.filter((L) => L.z).length, built: s.stats.built, talks: s.stats.talks, ended: s.ended, demoDone: !!g.demoDone, papers: g.papers || 0, keys: Object.keys(g.ui.keys).length, mayors: g.ui.mayors.length, paper: g.ui.paperOpen(), demo: g.demo ? { step: g.demo.stepName, done: g.demo.done, errors: g.demo.errors || [] } : null, renderer: g.renderer.info.render };
    },
    selfCheck() {
        const g = game, checks = [], r = simSelfCheck();
        if (!r.ok) checks.push(...r.checks.map((c) => 'sim: ' + c));
        if (!g.city.chunks.size || [...g.city.chunks.values()].some((c) => !c.group)) checks.push('city: a chunk was never built');
        if (g.city.colliders.length < 20) checks.push('city: too few colliders ' + g.city.colliders.length);
        if (TRACKS.length < 100) checks.push('music: only ' + TRACKS.length + ' tracks');
        if (!g.city.static) checks.push('city: no streets');
        if (g.life.cars.length < 10 || g.life.peds.length < 30) checks.push('life: too few cars or walkers');
        if (frameErrs) checks.push('frame errors: ' + frameErrs + ' ' + errLog[0]);
        return { ok: checks.length === 0, checks, sim: r };
    },
    takeOffice: (cont = false) => game.takeOffice(cont),
    page: (i) => game.gotoPage(i),
    setSpeed: (i) => game.setSpeed(i),
    startDemo: (opts = {}) => { game.demo = new DemoMayor(game, opts); return true; },
    stopDemo: () => { game.demo = null; },
    musicLog: () => game.music.log.slice(),
    save: () => game.saveGame(true), load: () => game.loadGame(),
    zone: (id, z) => game.sim.zone(id, z),
};
