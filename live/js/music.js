// music.js — JazzTown CityLifer v3.00. The JazzTown Songbook: 120 tracks by Douglas P. Stoothoff (final versions only;
// tools/build_music.py chose them) in three pools — DAY, NIGHT and CLUB — plus the original 2025 night bed on the title
// (v3.01: identified by Douglas as catalog 0741A, "The Unlikeliness Sets The Boundary (Alpha Remaster)" from the album
// ErbEšrā; v3.00 called it "Moonlit Roads"). The city picks the pool (daylight, after dark, or standing outside a club at night); a pool
// change waits at least 30 s (v2.00's MIN_TRANSITION_INTERVAL) and crossfades (two <audio> elements). Each pool is a
// shuffle bag: nothing repeats until the pool is spent. Every start is logged for the promo recorder's audio mix.
import { TRACKS } from './tracks.js';

const MIN_SWITCH_MS = 30000, FADE_MS = 2500;
export const ARTIST_SEARCH = 'Doug Stoothoff';
export const SERVICES = {
    spotify: { label: 'Spotify', url: (q) => 'https://open.spotify.com/search/' + encodeURIComponent(q) },
    soundcloud: { label: 'SoundCloud', url: (q) => 'https://soundcloud.com/search?q=' + encodeURIComponent(q) },
    youtube: { label: 'YouTube', url: (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) },
    apple: { label: 'Apple', url: (q) => 'https://music.apple.com/us/search?term=' + encodeURIComponent(q) },
    amazon: { label: 'Amazon', url: (q) => 'https://music.amazon.com/search/' + encodeURIComponent(q) },
    tidal: { label: 'Tidal', url: (q) => 'https://listen.tidal.com/search?q=' + encodeURIComponent(q) },
};

export class Music {
    constructor({ muted = false } = {}) {
        this.tracks = TRACKS; this.byPool = { day: [], night: [], club: [] };
        for (const t of TRACKS) (this.byPool[t.pool] ||= []).push(t);
        this.title = TRACKS.find((t) => t.original) || TRACKS[0];
        this.bags = {}; this.pool = null; this.current = null; this.lastSwitch = -1e9; this.volume = 0.55; this.muted = muted; this.shuffle = true;
        this.listeners = []; this.log = []; this.unlocked = false; this.probe = muted;
        if (typeof Audio !== 'undefined') { this.a = new Audio(); this.b = new Audio(); for (const el of [this.a, this.b]) { el.preload = 'auto'; el.addEventListener('ended', () => { if (el === this.active) this.next(); }); el.addEventListener('error', () => { if (el === this.active) { this.errors = (this.errors || 0) + 1; setTimeout(() => this.next(), 400); } }); } this.active = this.a; }
    }
    on(fn) { this.listeners.push(fn); }
    emit() { for (const fn of this.listeners) try { fn(this.current, this.pool); } catch (_) { /* HUD trouble never stops the music */ } }
    unlock() { if (this.unlocked) return; this.unlocked = true; if (this.current && this.active && !this.probe) this.active.play().catch(() => {}); }
    bagNext(pool) {
        const list = this.byPool[pool] && this.byPool[pool].length ? this.byPool[pool] : this.tracks;
        if (!this.shuffle) { const i = list.indexOf(this.current); return list[(i + 1) % list.length]; }
        let bag = this.bags[pool]; if (!bag || !bag.length) { bag = this.bags[pool] = list.slice(); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag[bag.length - 1] === this.current && bag.length > 1) bag.unshift(bag.pop()); }
        return bag.pop();
    }
    /** mode: 'title' | 'day' | 'night' | 'club'. Switches pool (respecting the 30 s floor unless forced). */
    setMode(mode, force = false) {
        if (this.locked) return;   // the promo recorder chooses the cues itself and keeps the bar in step with the video
        if (mode === this.pool) return;
        const now = performance.now();
        // walking up to a club is deliberate: its set starts at once; every other change waits out the 30 s floor
        if (!force && mode !== 'club' && this.current && now - this.lastSwitch < MIN_SWITCH_MS) return;
        this.pool = mode; this.lastSwitch = now;
        this.play(mode === 'title' ? this.title : this.bagNext(mode));
    }
    next() { if (!this.pool || this.locked) return; this.play(this.pool === 'title' ? this.bagNext('night') : this.bagNext(this.pool)); }
    play(track) {
        if (!track) return; this.current = track;
        this.log.push({ t: performance.now(), id: track.id, title: track.title, file: track.file, pool: this.pool });
        if (this.log.length > 400) this.log.splice(0, 100);
        if (this.a) {
            const from = this.active, to = from === this.a ? this.b : this.a; this.active = to;
            to.src = track.file; to.currentTime = 0; to.volume = 0;
            if (!this.probe && this.unlocked) to.play().catch(() => {});
            this.fade(from, to);
        }
        this.emit();
    }
    fade(from, to) {
        const t0 = performance.now(), v = () => (this.muted ? 0 : this.volume);
        clearInterval(this._fade);
        this._fade = setInterval(() => {
            const k = Math.min(1, (performance.now() - t0) / FADE_MS);
            to.volume = v() * k; if (from && from !== to) { from.volume = v() * (1 - k); }
            if (k >= 1) { clearInterval(this._fade); if (from && from !== to) { from.pause(); from.removeAttribute('src'); } }
        }, 50);
    }
    setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); if (this.active) this.active.volume = this.muted ? 0 : this.volume; }
    toggleMute() { this.muted = !this.muted; this.setVolume(this.volume); return this.muted; }
    toggleShuffle() { this.shuffle = !this.shuffle; this.bags = {}; if (this.shuffle && this.pool && !this.locked) this.next(); return this.shuffle; }   // v3.01: switching shuffle on deals a new track at once (Riders' shuffle button)
    searchUrl(service, track = this.current) { return track ? SERVICES[service].url(`${ARTIST_SEARCH} ${track.title.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || track.title}`) : ''; }   // v3.01: parentheticals ("(Alpha Remaster)") left out of the search
    position() { return this.active ? { t: this.active.currentTime || 0, d: this.active.duration || 0 } : { t: 0, d: 0 }; }
}

/** Small synthesized sound effects (no files): click, zone paint, cash register, newspaper, horn, trolley bell, fanfare. */
export class Sfx {
    constructor({ muted = false } = {}) { this.volume = 0.6; this.muted = muted; this.ctx = null; }
    ensure() { if (this.ctx || typeof AudioContext === 'undefined') return this.ctx; try { this.ctx = new AudioContext(); } catch (_) { this.ctx = null; } return this.ctx; }
    tone(freq, dur, type = 'sine', gain = 0.2, when = 0, slide = 0) {
        if (this.muted || this.volume <= 0) return; const c = this.ensure(); if (!c) return;
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
        o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * this.volume, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    noise(dur, gain = 0.2, when = 0, hp = 800) {
        if (this.muted || this.volume <= 0) return; const c = this.ensure(); if (!c) return;
        const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = hp; g.gain.value = gain * this.volume;
        s.buffer = b; s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + when);
    }
    play(name) {
        switch (name) {
            case 'click': this.tone(880, 0.05, 'triangle', 0.12); break;
            case 'paint': this.tone(520, 0.08, 'triangle', 0.14); this.tone(780, 0.08, 'triangle', 0.1, 0.05); break;
            case 'deny': this.tone(200, 0.18, 'square', 0.08); break;
            case 'cash': this.tone(1320, 0.08, 'square', 0.07); this.tone(1760, 0.3, 'triangle', 0.12, 0.07); this.noise(0.12, 0.08, 0, 3000); break;
            case 'paper': this.noise(0.25, 0.25, 0, 600); this.tone(140, 0.12, 'sine', 0.2, 0.02); break;
            case 'horn_old': this.tone(330, 0.32, 'sawtooth', 0.08, 0, 140); this.tone(470, 0.3, 'sawtooth', 0.07, 0.3, -160); break;
            case 'horn': this.tone(440, 0.22, 'square', 0.05); this.tone(554, 0.22, 'square', 0.04); break;
            case 'bell': this.tone(1568, 0.5, 'sine', 0.12); this.tone(1568, 0.5, 'sine', 0.1, 0.28); this.tone(3136, 0.3, 'sine', 0.03); break;
            case 'key': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, i * 0.09)); break;
            case 'talk': this.tone(300 + Math.random() * 200, 0.05, 'triangle', 0.08); this.tone(250 + Math.random() * 200, 0.05, 'triangle', 0.08, 0.07); break;
            case 'decade': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.1, i * 0.14)); break;
        }
    }
}
