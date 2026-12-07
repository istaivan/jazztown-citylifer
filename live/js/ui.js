// ui.js — JazzTown CityLifer v3.00. Everything drawn in HTML over the 3D city: the splash deck (Riders of the Nine
// Planes' carousel, retold in JazzTown's plot and art-deco dress — title, story, five live tutorials, commands, the
// decades, the chronicle, the Songbook, Keys to the City, the Hall of Mayors, the dev notes and the line-count tally),
// the HUD, the mayor's toolbar, the treasury, the Clarion newspaper, street talk, toasts, now-playing, pause and finale.
import { ERAS, EVENTS, ZONES } from './eras.js';
import { SERVICES, KEYS, VERSION, ZONE_COST } from './sim.js';
import { TRACKS } from './tracks.js';
import { TALLY_ROWS, TALLY_TOTALS, TALLY_VERSION } from './linecount.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
const stars = (n) => '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '') + '☆'.repeat(Math.max(0, 5 - Math.ceil(n)));
export const COPYRIGHT = '© 2025, 2026 Douglas P. Stoothoff';

/** The deck, in order. `demo` names the live camera the city plays behind the page (main.js runs it). */
export const SPLASH_DECK = [
    { id: 'title', demo: 'orbit' },
    { id: 'story1', demo: 'river' }, { id: 'story2', demo: 'skyline' },
    { id: 'tutorial1', demo: 'street', tut: true }, { id: 'tutorial2', demo: 'map', tut: true }, { id: 'tutorial3', demo: 'treasury', tut: true },
    { id: 'tutorial4', demo: 'club', tut: true }, { id: 'tutorial5', demo: 'decades', tut: true },
    { id: 'commands', demo: 'orbit' }, { id: 'eras', demo: 'skyline' }, { id: 'chronicle', demo: 'orbit' }, { id: 'songbook', demo: 'club' },
    { id: 'keys', demo: 'orbit' }, { id: 'mayors', demo: 'skyline' }, { id: 'dev1', demo: 'orbit' }, { id: 'dev2', demo: 'map' }, { id: 'tally', demo: 'orbit' },
];
export const TUTORIALS = {
    tutorial1: { heading: 'WALKING THE BEAT', body: ['WASD or ARROW KEYS walk the Mayor down the sidewalk; SHIFT to hurry. Hold any mouse button and move the mouse to turn and tilt the camera around the Mayor (or Q / R); the wheel zooms; V for first person.', 'Stop a citizen with E. They will tell you what the city thinks — of the taxes, the clubs, the crime, the newspaper — in the words of their decade.', 'Cars stop for you; the streetcar does not. Mind the tracks.'] },
    tutorial2: { heading: "THE MAYOR'S MAP", body: ['B flies up to the Mayor\'s map. Pick a zone — 1 Residential, 2 Commercial, 3 Industrial, 4 JAZZ — and click or drag across lots.', 'The view is yours, Total War style: hold the WHEEL BUTTON and move the mouse to turn and tilt over the city (or ALT + drag; Q E turn, R F tilt). Hold the RIGHT BUTTON and drag to slide the map (or SHIFT + drag, or WASD); the wheel zooms from the clouds down to the rooftops.', 'Zoned lots build themselves when the city wants them: watch the scaffolds, the cranes, the storeys rising. 0 clears a lot; L protects a building as a landmark, so it keeps its decade forever.', 'Zoning costs the treasury. The demand bars in the Treasury say what the city is hungry for.'] },
    tutorial3: { heading: 'THE TREASURY', body: ['T opens the Treasury. The TAX RATE pays for everything — and every point over nine percent costs you happiness on the street.', 'Fund POLICE, FIRE, HEALTH, TRANSIT and CULTURE from 0 to 150 percent. Police keep crime down (it climbs in Prohibition); Culture feeds the jazz.', 'Every storey in the city costs upkeep. Stay out of the red: debt costs interest and makes people nervous.'] },
    tutorial4: { heading: 'AFTER HOURS', body: ['At night JazzTown changes: windows light, marquees chase, neon hums, and the jazz zones (J) open their doors.', 'Clubs earn the most after dark and raise JAZZ CULTURE, which raises happiness and land value around them. Walk up to a club at night and the music changes to the club\'s set.', 'The band on the park bandstand plays from mid-morning to midnight. Visit five clubs after dark for a Key to the City.'] },
    tutorial5: { heading: 'THE TURNING DECADES', body: ['One city month is one day and one night. , and . change the speed, from a slow stroll to 512x; P pauses.', 'Each new decade restyles the street — new buildings in the new style, new cars, new clothes, new lamps — while the old buildings stand until the city redevelops them.', 'The Clarion reports every turning point from 1910 to 2020. Your MAYOR RATING (stars) weighs happiness, jazz, the books and growth. Govern to 2020 and history will judge your term.'] },
};
export const COMMANDS = [
    ['WASD / Arrows', 'walk the city (SHIFT hurries)'], ['Hold & drag / Q R', 'turn and tilt the camera around the Mayor'], ['Wheel-button drag', 'turn and tilt the map, Total War style (ALT+drag · Q E · R F)'], ['Right-button drag', 'slide the map (SHIFT+drag · WASD)'], ['Mouse wheel', 'zoom'], ['V', 'first person / third person'],
    ['E', 'talk to the nearest citizen'], ['B', "the Mayor's map (bird view) and back"], ['1 2 3 4', 'zone Residential / Commercial / Industrial / Jazz'],
    ['0', 'clear a lot'], ['L', 'protect a building as a landmark'], ['Click / drag', 'paint the chosen zone (map view)'], ['T', 'the Treasury: tax and services'],
    [', and .', 'slower / faster (pause to 512x)'], ['P', 'pause the calendar'], ['N  /  SHIFT+N', 'next track / shuffle'], ['M', 'mute music'], ['H', 'this deck (help)'],
    ['ESC', 'pause menu: save, load, retire, title'], ['F11', 'fullscreen'],
];
const STORY = {
    story1: ['THE RIVER TOWN', ['It is New Year\'s Day, 1910. JazzTown is a river town of half a million souls: gas lamps on every corner, a new streetcar line up the avenue, a Beaux-Arts City Hall that still smells of fresh paint, and Union Station at the top of the hill.', 'Down on the levee, where the riverboats tie up, three little rooms have started booking musicians from the South. Nobody has a word for the music yet.', 'You have just been sworn in as Mayor. The city is yours to zone, to tax, to fund — and to walk.']],
    story2: ['A CENTURY IN SWING', ['The calendar will run from 1910 to 2020. Every decade the city restyles itself: Edwardian brick, Art Deco towers, Streamline Moderne, Mid-Century glass, Brutalist concrete, the Postmodern, the Deconstructed, the Restored, the Contemporary, the Parametric, the Futuristic.', 'Prohibition, the Crash, the Swing Era, the War, Bebop, the Freeway Plan, Urban Renewal, the Fiscal Crisis, the Lofts, the Restoration, the Festival, Heritage Protection — the Clarion will tell you when each arrives.', 'Through all of it, the music never stops. Keep it that way.']],
};

export class UI {
    constructor(game) {
        this.g = game; this.deckIdx = 0; this.toastQ = []; this.lastHud = 0; this.titleHue = 0;
        this.keys = load('jazztown.v3.keys', {}); this.mayors = load('jazztown.v3.mayors', []);
        this.bindMusicHud(); this.renderDots();
        $('dots').addEventListener('click', (e) => { const i = [...$('dots').children].indexOf(e.target); if (i >= 0) this.g.gotoPage(i); });
    }
    // ── splash deck ───────────────────────────────────────────────────────────────────────────────────────────────
    renderDots() { $('dots').innerHTML = SPLASH_DECK.map(() => '<i></i>').join(''); }
    showDeck(on) { for (const id of ['splash', 'dots', 'navhint']) $(id).classList.toggle('hidden', !on); }
    renderPage(i) {
        this.deckIdx = i; const P = SPLASH_DECK[i], el = $('splash');
        [...$('dots').children].forEach((d, k) => d.classList.toggle('on', k === i));
        el.classList.toggle('demo', !!P.tut);
        el.innerHTML = `<div class="page deco ${P.tut ? 'tut' : ''}">${this.pageHtml(P.id)}</div>`;
        if (P.id === 'songbook') this.markSongbook(false);   // v3.01: the list opens on the playing track
    }
    /** v3.01 the Songbook page follows the music: whenever a track starts (next, shuffle, a pool change, the end of a
     *  track) the ♪ and the gold row move to it and the list scrolls to centre it. v3.00 drew the mark once, at render. */
    markSongbook(smooth = true) {
        if (SPLASH_DECK[this.deckIdx]?.id !== 'songbook') return null;
        const page = document.querySelector('#splash .page'), cur = this.g.music.current; if (!page) return null;
        let row = null;
        page.querySelectorAll('tr.sb-row').forEach((tr) => { const on = !!cur && tr.dataset.tid === cur.id; tr.classList.toggle('playing', on); const n = tr.querySelector('.sb-note'); if (n) n.textContent = on ? '♪ ' : ''; if (on) row = tr; });
        if (row) { const r = row.getBoundingClientRect(), b = page.getBoundingClientRect(); if (r.top < b.top + 60 || r.bottom > b.bottom - 12) page.scrollTo({ top: Math.max(0, page.scrollTop + (r.top - b.top) - b.height / 2 + r.height / 2), behavior: smooth ? 'smooth' : 'auto' }); }
        return row;
    }
    pageHtml(id) {
        const g = this.g, sim = g.sim, save = g.savedSummary();
        if (id === 'title') return `<div class="fan">◆ ◇ ◆</div><h1>JAZZTOWN</h1><h1 style="font-size:44px;letter-spacing:10px">CITYLIFER</h1>
            <div class="sub">A CENTURY IN SWING · 1910 – 2020</div>
            <p style="text-align:center;color:#bfae8a">Govern a river town through a hundred and ten years of jazz. Zone it, tax it, fund it — then walk its streets at night and hear what it sounds like.</p>
            <div class="press">PRESS SPACE TO TAKE OFFICE</div>
            ${save ? `<div class="copy" style="color:#ffd36a">C — continue your term (${esc(save)})</div>` : ''}
            <div class="copy">v${VERSION} · ${TRACKS.length} tracks by Douglas P. Stoothoff · ${COPYRIGHT}</div>`;
        if (STORY[id]) { const [h, ps] = STORY[id]; return `<h2>${h}</h2>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}<div class="press" style="font-size:14px">SPACE to take office · ▶ next page</div>`; }
        if (TUTORIALS[id]) { const T = TUTORIALS[id]; return `<h2 style="font-size:20px">${T.heading}</h2><ul>${T.body.map((b) => `<li>${esc(b)}</li>`).join('')}</ul><div class="demo-tag">◆ LIVE DEMONSTRATION BEHIND THIS PAGE ◆</div>`; }
        if (id === 'commands') return `<h2>COMMANDS</h2><div class="keys">${COMMANDS.map(([k, v]) => `<b>${esc(k)}</b><span>${esc(v)}</span>`).join('')}</div>`;
        if (id === 'eras') return `<h2>THE DECADES</h2><table><tr><th>Decade</th><th>Style</th><th>Street</th><th>Headline</th></tr>${ERAS.map((e) => `<tr><td>${e.decade}s</td><td><span class="swatch" style="background:#${e.base.toString(16).padStart(6, '0')}"></span>${e.label}</td><td>${e.car.kind}, ${e.lamp} lamps, ${e.npc.clothing}</td><td style="font-size:11px">${esc(e.headline)}</td></tr>`).join('')}</table>`;
        if (id === 'chronicle') return `<h2>THE CHRONICLE</h2><table>${EVENTS.map((e) => `<tr><td style="color:#ffd36a">${e.year}</td><td><b>${esc(e.title)}</b><br><span style="font-size:12px;color:#d8ccb0">${esc(e.text)}</span></td><td>${sim.fired.includes(e.year) ? '✓' : ''}</td></tr>`).join('')}</table>`;
        if (id === 'songbook') { const cur = g.music.current; const rows = TRACKS.map((t, k) => `<tr class="sb-row${cur && cur.id === t.id ? ' playing' : ''}" data-tid="${esc(t.id)}"><td>${k + 1}</td><td><span class="sb-note">${cur && cur.id === t.id ? '♪ ' : ''}</span>${esc(t.title)}</td><td style="color:#bfae8a">${esc(t.album || '')}</td><td>${t.pool.toUpperCase()}</td></tr>`).join('');   // v3.01: rows carry their track id; markSongbook() moves the ♪ and the gold row with the music
            return `<h2>THE JAZZTOWN SONGBOOK</h2><p style="text-align:center;color:#bfae8a">${TRACKS.length} tracks by Douglas P. Stoothoff — the day bed, the night bed, and the club sets. Final versions only. The pool follows the sun, and the club set plays when you stand outside a club after dark.</p><table><tr><th>#</th><th>Title</th><th>Album</th><th>Pool</th></tr>${rows}</table>`; }
        if (id === 'keys') return `<h2>KEYS TO THE CITY</h2><table>${KEYS.map((k) => `<tr><td>${this.keys[k.id] ? '🗝' : '·'}</td><td><b style="color:${this.keys[k.id] ? '#ffd36a' : '#8a7d62'}">${esc(k.name)}</b></td><td style="font-size:12px">${esc(k.desc)}</td><td style="font-size:11px;color:#bfae8a">${this.keys[k.id] ? esc(this.keys[k.id]) : ''}</td></tr>`).join('')}</table><p style="text-align:center;color:#bfae8a;font-size:12px">${Object.keys(this.keys).length} of ${KEYS.length} keys won, across every term.</p>`;
        if (id === 'mayors') return `<h2>THE HALL OF MAYORS</h2>${this.mayors.length ? `<table><tr><th>#</th><th>Mayor</th><th>Rating</th><th>Left office</th><th>Population</th><th>Jazz</th></tr>${this.mayors.slice(0, 12).map((m, i) => `<tr><td>${i + 1}</td><td style="color:#ffd36a;letter-spacing:3px">${esc(m.name)}</td><td>${stars(m.stars)}</td><td>${m.year}</td><td>${Math.round(m.pop).toLocaleString('en-US')}</td><td>${m.jazz}</td></tr>`).join('')}</table>` : '<p style="text-align:center">No mayor has finished a term yet. History is waiting.</p>'}`;
        if (id === 'dev1') return `<h2>FROM ROSEBUD TO THE ROSE CITY</h2><p>JazzTown CityLifer began in 2025 on Rosebud AI as "JazzTown CityLifer 24/7": a React and three.js city that aged from 1910 to 2020, changing its buildings, sims, cars and street lamps each decade to a day-and-night jazz soundtrack. Versions 1.00 to 1.97 added the walkable city, the bird view, the night sky with its planets and fireflies, the music HUD and chat with citizens; 2.00 "Polyhedra" rebuilt the models from polyhedra.</p><p>2.10 "Passive Metro" planned the rest — four zones including JAZZ, a tax and service budget, happiness and jazz culture, buildings that grow, a monthly budget, a Mayor Rating — and was lost before it was kept. Version 3.00 builds all of it, offline, with every model rebuilt to the standard of Flight of the Flightless's HD fleet, and a Songbook twelve times the size of the original ten beds.</p>`;
        if (id === 'dev2') { const st = g.stats(); return `<h2>HOW THE CITY IS BUILT</h2><p>Every building, car, sim and lamp is built from low-poly parts with rounded and chamfered edges — sills, lintels, muntins, dentils, fire escapes, marquee bulbs, fenders, spoked wheels, hat brims, saxophone keys — then merged by material and instanced by shape, so the whole city draws in a few hundred calls. Each building keeps the decade it was built in.</p><div class="grid2"><div>City triangles: <b>${(st.tris / 1e6).toFixed(2)} M</b></div><div>Draw calls (city): <b>${st.draws}</b></div><div>Chunk rebuilds: <b>${st.rebuilds}</b></div><div>Last chunk build: <b>${st.buildMs.toFixed(1)} ms</b></div><div>Walkers / cars: <b>${st.peds} / ${st.cars}</b></div><div>Tracks: <b>${TRACKS.length}</b></div></div><p style="font-size:12px;color:#bfae8a">tools/model_census.mjs holds every model in every decade to the detail floor; tools/battery.mjs runs the harness with (X/Y) lines; tools/ship.mjs packs the itch, FULL, ARCHIVE_FULL and Steam-depot zips and the Windows EXE.</p>`; }
        if (id === 'tally') return `<h2>THE TALLY</h2><table><tr><th>Language</th><th>Lines</th><th>Files</th><th>What it is</th></tr>${TALLY_ROWS.map((r) => `<tr><td>${esc(r.lang)}</td><td>${r.lines.toLocaleString('en-US')}</td><td>${r.files}</td><td style="font-size:12px">${esc(r.what)}</td></tr>`).join('')}</table><p style="text-align:center">Code <b>${TALLY_TOTALS.codeLines.toLocaleString('en-US')}</b> lines in ${TALLY_TOTALS.codeFiles} files · docs ${TALLY_TOTALS.docs.toLocaleString('en-US')} · data ${TALLY_TOTALS.data.toLocaleString('en-US')} · <b>${TALLY_TOTALS.grand.toLocaleString('en-US')}</b> in all</p><p style="text-align:center;font-size:11px;color:#bfae8a">Counted for v${TALLY_VERSION} by tools/linecount.py.</p>`;
        return '';
    }

    // ── HUD ───────────────────────────────────────────────────────────────────────────────────────────────────────
    showPlayHud(on) { for (const id of ['hud', 'where', 'minimap']) $(id).classList.toggle('hidden', !on); }
    hud(now) {
        if (now - this.lastHud < 200) return; this.lastHud = now;
        const g = this.g, s = g.sim, era = s.era, hh = Math.floor(s.hour), mm = Math.floor((s.hour % 1) * 60);
        this.titleHue = (this.titleHue + 7) % 360;
        const net = s.ledger.net, speed = g.speedLabel();
        $('hud').innerHTML = `<div class="title" style="color:hsl(${this.titleHue},70%,70%)">JAZZTOWN</div>
            <div class="row"><span class="lbl">Date</span><span class="val">${s.dateString()} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</span></div>
            <div class="row"><span class="lbl">Population</span><span class="val">${Math.round(s.pop).toLocaleString('en-US')}</span></div>
            <div class="row"><span class="lbl">Treasury</span><span class="val">${money(s.money)} <span class="net ${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : ''}${money(net)}/mo</span></span></div>
            <div class="row"><span class="lbl">Happiness</span><span class="val">${Math.round(s.happiness)}</span></div><div class="bar"><i style="width:${s.happiness}%"></i></div>
            <div class="row"><span class="lbl">Jazz culture</span><span class="val">${Math.round(s.jazz)}</span></div><div class="bar jazz"><i style="width:${s.jazz}%"></i></div>
            <div class="row"><span class="lbl">Mayor Rating</span><span class="stars">${stars(s.stars)}</span></div>
            <div class="row"><span class="lbl">Building Style</span><span class="val">${era.label}</span></div>
            <div class="row"><span class="lbl">Sim Style</span><span class="val">${era.npc.clothing[0].toUpperCase() + era.npc.clothing.slice(1)}</span></div>
            <div class="speed">${speed} · ${g.mode === 'map' ? "MAYOR'S MAP" : g.firstPerson ? 'FIRST PERSON' : 'ON FOOT'} · ${s.prohibition ? 'PROHIBITION' : era.decade + 's'}</div>`;
        $('where').innerHTML = g.whereText();
        if (!$('panel-budget').classList.contains('hidden')) this.budgetLive();
        if (g.mode === 'map') this.toolbarHint();
        this.minimap();
    }
    minimap() {
        const g = this.g, cv = $('minimap').querySelector('canvas'), x = cv.getContext('2d'), S = cv.width, sc = S / 170;
        x.fillStyle = '#2a2a2e'; x.fillRect(0, 0, S, S);
        const half = 72, k = (S - 10) / (half * 2 + 6), o = S / 2;
        g.sim.lots.forEach((L, i) => { const gm = g.lotGeom(i); x.fillStyle = L.lm ? '#e3dccb' : L.z ? '#' + ZONES[L.z].color.toString(16).padStart(6, '0') : '#58704a'; if (L.z && L.f === 0) x.globalAlpha = 0.45; if (L.c >= 0) x.fillStyle = '#f2b51f'; x.fillRect(o + (gm.x - gm.w / 2) * k, o + (gm.z - gm.d / 2) * k, gm.w * k, gm.d * k); x.globalAlpha = 1; });
        x.fillStyle = '#3a6f8f'; x.fillRect(0, o + 75 * k, S, S); x.fillStyle = '#6f6a62'; x.fillRect(o - 3.5 * k, o + 74 * k, 7 * k, S);
        const p = g.playerPos(); x.save(); x.translate(o + p.x * k, o + p.z * k); x.rotate(-(g.mode === 'map' ? g.mapYaw : g.camYaw)); x.fillStyle = '#ffd36a'; x.beginPath(); x.moveTo(0, -6 * sc); x.lineTo(4 * sc, 4 * sc); x.lineTo(-4 * sc, 4 * sc); x.fill(); x.restore();
    }
    // ── mayor's toolbar + treasury ─────────────────────────────────────────────────────────────────────────────────
    showToolbar(on) { $('toolbar').classList.toggle('hidden', !on); if (on) this.renderToolbar(); }
    renderToolbar() {
        const g = this.g, t = g.tool, cost = Math.round(ZONE_COST * g.sim.eraMoney);
        const b = (k, label, cls = '') => `<button data-tool="${k}" class="${cls}${t === k ? ' on' : ''}" title="${label}">${label}</button>`;
        $('toolbar').innerHTML = `<h4>MAYOR'S MAP</h4><div class="tools">${b('R', '1 · R', 'z')}${b('C', '2 · C', 'z')}${b('I', '3 · I', 'z')}${b('J', '4 · JAZZ', 'z')}${b('X', '0 · clear')}${b('L', 'L · keep')}</div>
            <div class="tools" style="margin-top:5px"><button data-act="budget">T · Treasury</button><button data-act="slower">, slower</button><button data-act="faster">. faster</button></div>
            <div class="hint" id="tool-hint">Zoning: ${money(cost)} a lot (double over a building).</div>`;
        $('toolbar').querySelectorAll('button[data-tool]').forEach((el) => el.onclick = () => { g.setTool(el.dataset.tool); });
        $('toolbar').querySelectorAll('button[data-act]').forEach((el) => el.onclick = () => g.action(el.dataset.act));
    }
    toolbarHint() {
        const g = this.g, id = g.hoverLot, el = $('tool-hint'); if (!el) return;
        if (id == null || id < 0) { el.textContent = g.tool ? `Tool: ${g.tool === 'X' ? 'clear' : g.tool === 'L' ? 'landmark' : ZONES[g.tool].name}. Click or drag across lots.` : 'No zone tool: drag to slide the map. Pick a zone to paint lots.'; return; }
        const L = g.sim.lots[id];
        el.innerHTML = `Lot ${id}: <b>${L.z ? ZONES[L.z].name : 'unzoned'}</b> · ${L.c >= 0 ? `building ${Math.round(L.c * 100)}% (to ${L.t} storeys)` : L.f ? `${L.f} storeys, built ${L.e}s` : 'empty'}${L.keep ? ' · LANDMARK' : ''}${L.decay ? ' · run down' : ''}<br>Land value ${(L.lv * 100).toFixed(0)}`;
    }
    toggleBudget(force) {
        const el = $('panel-budget'), on = force ?? el.classList.contains('hidden'); el.classList.toggle('hidden', !on); if (!on) return;
        const s = this.g.sim;
        const sl = (key, label, v, max, fmt) => `<div class="srow"><span>${label}</span><input type="range" min="0" max="${max}" value="${Math.round(v * 100)}" data-k="${key}"><span id="v-${key}">${fmt(v)}</span></div>`;
        el.innerHTML = `<h3>THE TREASURY</h3>${sl('tax', 'Tax rate', s.tax, 20, (v) => (v * 100).toFixed(1) + '%')}
            ${Object.entries(SERVICES).map(([k, d]) => sl(k, d.name, s.services[k], 150, (v) => Math.round(v * 100) + '%')).join('')}
            <div class="ledger" id="ledger"></div><div class="dem" id="demand"></div><div style="text-align:center;margin-top:8px"><button data-act="close">Close (T)</button></div>`;
        el.querySelectorAll('input[type=range]').forEach((inp) => inp.oninput = () => {
            const k = inp.dataset.k, v = inp.value / 100;
            if (k === 'tax') { s.setTax(v); $('v-tax').textContent = (s.tax * 100).toFixed(1) + '%'; } else { s.setService(k, v); $('v-' + k).textContent = Math.round(s.services[k] * 100) + '%'; }
        });
        el.querySelector('button[data-act=close]').onclick = () => this.toggleBudget(false);
        this.budgetLive();
    }
    budgetLive() {
        const s = this.g.sim, L = s.ledger;
        const led = $('ledger'); if (led) led.innerHTML = `<div class="row" style="display:flex;justify-content:space-between"><span>Income</span><span>${money(L.income)}/mo</span></div><div style="display:flex;justify-content:space-between"><span>Expenses</span><span>${money(L.expenses)}/mo</span></div><div style="display:flex;justify-content:space-between"><b>Net</b><b style="color:${L.net >= 0 ? '#8fd694' : '#ff7a6a'}">${money(L.net)}/mo</b></div><div style="display:flex;justify-content:space-between;font-size:11px;color:#bfae8a"><span>Unemployment ${(s.unemployment * 100).toFixed(0)}% · crime ${Math.round(s.crime)}</span><span>${s.prohibition ? 'Prohibition' : ''}</span></div>`;
        const dem = $('demand'); if (dem) dem.innerHTML = ['R', 'C', 'I', 'J'].map((z) => { const d = s.demand[z]; return `<div><div class="col"><i class="${d < 0 ? 'neg' : ''}" style="height:${Math.abs(d) * 50}%"></i></div>${z} demand</div>`; }).join('');
    }
    // ── the Clarion ───────────────────────────────────────────────────────────────────────────────────────────────
    showPaper(ev, sim) {
        const era = sim.era, el = $('paper');
        el.innerHTML = `<div class="mast">The JazzTown Clarion</div><div class="meta"><span>VOL. ${ev.year - 1909}</span><span>${esc(sim.dateString().toUpperCase())}</span><span>${era.decade < 1950 ? 'TWO CENTS' : era.decade < 1990 ? 'TEN CENTS' : 'ONE DOLLAR'}</span></div>
            <div class="head">${esc(ev.title)}</div><div class="text">${esc(ev.text)} ${esc(era.headline.charAt(0) + era.headline.slice(1).toLowerCase())}. The Mayor's office had no further comment, citing "a busy evening."</div>
            <div class="foot">— press SPACE or click to fold the paper —</div>`;
        el.classList.remove('hidden');
    }
    hidePaper() { $('paper').classList.add('hidden'); }
    paperOpen() { return !$('paper').classList.contains('hidden'); }
    // ── talk, prompt, toasts, now playing ─────────────────────────────────────────────────────────────────────────
    talk(text, sx, sy) { const el = $('talk'); if (text == null) { el.classList.add('hidden'); return; } el.textContent = text; el.style.left = sx + 'px'; el.style.top = sy + 'px'; el.classList.remove('hidden'); }
    movetalk(sx, sy, visible) { const el = $('talk'); if (el.classList.contains('hidden')) return; if (!visible) { el.classList.add('hidden'); return; } el.style.left = sx + 'px'; el.style.top = sy + 'px'; }
    prompt(text) { const el = $('prompt'); if (!text) { el.classList.add('hidden'); return; } el.innerHTML = text; el.classList.remove('hidden'); }
    toast(msg, cls = '', ms = 3200) {
        const el = document.createElement('div'); el.className = 'toast deco ' + cls; el.innerHTML = msg; $('toasts').appendChild(el);
        setTimeout(() => el.remove(), ms); while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    }
    nowPlaying(track, pool) {
        if (!track) return; const el = $('nowplaying');
        el.innerHTML = `<b>♪ ${esc(track.title)}</b>${esc(track.album || '')} — Douglas P. Stoothoff<br><span style="color:#bfae8a;font-size:11px">${track.original ? 'the original 2025 night bed' : pool === 'club' ? 'the club set' : pool === 'title' ? 'the title deck' : pool + ' pool'}${track.note && !track.original ? ' · ' + esc(track.note) : ''}${track.catalog ? ' · № ' + esc(track.catalog) : ''}</span>`;   // v3.01: label the TRACK (v3.00 called anything played on the title "the original 2025 night bed"), plus its catalog number
        el.classList.remove('hidden'); el.style.opacity = 1; clearTimeout(this._np);
        this._np = setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.classList.add('hidden'), 900); }, 5200);
        $('nowplaying').style.top = $('toolbar').classList.contains('hidden') ? '12px' : '230px';
    }
    /** v3.01 the service buttons OPEN the search page (v3.00 only copied the link, as 1.97 did): the desktop build hands it
     *  to the system browser through the host (jtDesktop.openListen -> shell.openExternal); a browser opens a new tab in
     *  the same click. If the tab is blocked (an embed without popups), the link is copied instead and the toast says so. */
    openListen(svc, label) {
        const m = this.g.music, url = m.searchUrl(svc); if (!url) return; const what = esc(m.current ? m.current.title : '');
        const copied = () => (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => this.toast(`The browser blocked the new tab, so the ${esc(label)} link is copied for "${what}"`)).catch(() => this.toast(esc(url)));
        this.lastListen = { svc, url, via: null };
        const desk = window.jtDesktop;
        if (desk && typeof desk.openListen === 'function') {
            this.lastListen.via = 'desktop';
            desk.openListen(url, label).then((r) => { this.lastListen.result = r; if (r && r.ok) this.toast(`Opening ${esc(label)} in your browser: "${what}"`); else if (!(r && r.reason === 'slow-down')) copied(); }).catch(copied);
            return;
        }
        let w = null; try { w = window.open(url, '_blank'); } catch (_) { w = null; }
        if (w) { try { w.opener = null; } catch (_) { /* cross-origin already */ } this.lastListen.via = 'tab'; this.toast(`Opening ${esc(label)} in a new tab: "${what}"`); }
        else { this.lastListen.via = 'copied'; copied(); }
    }
    bindMusicHud() {
        const m = this.g.music, sfx = this.g.sfx;
        const sync = (track, pool) => { this.markSongbook(); $('track-title').textContent = track ? track.title : '—'; $('music-album').textContent = track ? (track.album || '') : ''; $('music-pool').textContent = (pool || '—').toUpperCase(); $('music-count').textContent = `${TRACKS.length} tracks`; if (track) this.nowPlaying(track, pool); };
        m.on(sync); sync(m.current, m.pool);
        document.querySelectorAll('#music-hud button[data-svc]').forEach((b) => b.onclick = () => this.openListen(b.dataset.svc, b.textContent));
        $('music-next').onclick = () => m.next();
        $('music-shuffle').onclick = () => { const on = m.toggleShuffle(); $('music-shuffle').style.color = on ? '#ffd36a' : ''; this.toast('Shuffle ' + (on ? 'on — a new track' : 'off')); };
        $('music-mute').onclick = () => { $('music-mute').textContent = m.toggleMute() ? '🔇' : '🔊'; };
        $('music-vol').oninput = (e) => m.setVolume(e.target.value / 100);
        $('sfx-vol').oninput = (e) => { sfx.volume = e.target.value / 100; sfx.play('click'); };
        $('music-shuffle').style.color = m.shuffle ? '#ffd36a' : '';
    }
    // ── pause, finale, keys, mayors ───────────────────────────────────────────────────────────────────────────────
    showPause(on) {
        const el = $('pause'); el.classList.toggle('hidden', !on); if (!on) return;
        el.innerHTML = `<h2>INTERMISSION</h2><button data-a="resume">Resume</button><button data-a="save">Save the city</button><button data-a="load">Load the saved city</button><button data-a="budget">The Treasury</button><button data-a="help">Help (the deck)</button><button data-a="quality">Shadows: ${this.g.quality.shadows ? 'on' : 'off'}</button><button data-a="retire">Retire from office</button><button data-a="title">Return to the title</button>`;
        el.querySelectorAll('button').forEach((b) => b.onclick = () => this.g.action('pause:' + b.dataset.a));
    }
    pauseOpen() { return !$('pause').classList.contains('hidden'); }
    showFinale(on, sim) {
        const el = $('finale'); el.classList.toggle('hidden', !on); if (!on) return;
        el.innerHTML = `<h2>${sim.ended ? 'A CENTURY OF JAZZTOWN' : 'THE MAYOR RETIRES'}</h2><p>${sim.dateString()}<br>Population ${Math.round(sim.pop).toLocaleString('en-US')} · jazz ${Math.round(sim.jazz)} · happiness ${Math.round(sim.happiness)}</p>
            <p style="font-size:26px;color:#ffd36a">${stars(sim.stars)}</p><p>Sign the Hall of Mayors:</p><input id="initials" maxlength="3" value="${esc(load('jazztown.v3.lastInitials', 'DPS'))}"><button data-a="sign">Sign the Hall</button><button data-a="skip">Leave without signing</button>`;
        const inp = $('initials'); setTimeout(() => inp.focus(), 50);
        el.querySelectorAll('button').forEach((b) => b.onclick = () => this.g.action('finale:' + b.dataset.a, inp.value));
    }
    finaleOpen() { return !$('finale').classList.contains('hidden'); }
    signHall(name, sim) {
        name = (name || 'DPS').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'DPS'; save('jazztown.v3.lastInitials', name);
        this.mayors.push({ name, stars: sim.stars, score: +sim.score.toFixed(4), year: sim.year, pop: Math.round(sim.pop), jazz: Math.round(sim.jazz), when: new Date().toISOString().slice(0, 10) });
        this.mayors.sort((a, b) => b.score - a.score || b.year - a.year); this.mayors = this.mayors.slice(0, 50); save('jazztown.v3.mayors', this.mayors);
    }
    checkKeys(sim, sfx) {
        for (const k of KEYS) { if (this.keys[k.id]) continue; let ok = false; try { ok = k.test(sim); } catch (_) { ok = false; } if (!ok) continue;
            this.keys[k.id] = `${sim.year}`; save('jazztown.v3.keys', this.keys); this.toast(`🗝 Key to the City: <b>${esc(k.name)}</b><br><span style="font-size:11px">${esc(k.desc)}</span>`, 'key', 5200); sfx.play('key'); }
    }
    fade(on) { $('fade').style.opacity = on ? 1 : 0; }
}

export function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } }
export function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* storage full or blocked: the game still runs */ } }
