// ============================================================================
// desktop/main.js — Electron wrap of live/. JazzTown CityLifer v3.00 (Claude, 2026-12-02),
// after It's Time To Get Catty!'s wrap (Rosebud Cat Blaster 2025-06-27/desktop/main.js).
//
// Photograph of live/: no second art path, no second index.html, no game code here. The host adds a window that never
// paints black, a single instance, F11 fullscreen, and an ORIGIN: loadFile() is file://, where Chromium refuses ES
// module imports and fetch between files; a privileged custom scheme (jazztown://app) gives the page a real origin.
// Audio: the Songbook's Opus files are unpacked beside the asar and served as audio/ogg.
// Saves: localStorage in a persistent partition. Offline: live/ is fully vendored.
// Probe (JT_PROBE=1): muted, offscreen, network refused; boots, runs JT.selfCheck(), plays one Opus track end to end,
// writes PROBE {json} (and JT_PROBE_REPORT if set), exits 0/1. JT_SOFTWARE=1 adds software GL for GPU-less agents.
// ============================================================================
const { app, BrowserWindow, Menu, shell, net, protocol, session, ipcMain } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const LIVE = path.join(__dirname, '..', 'live');
const SCHEME = 'jazztown', ORIGIN = `${SCHEME}://app`, PARTITION = 'persist:jazztown';
const PROBE = process.env.JT_PROBE === '1';
if (PROBE) {
    app.commandLine.appendSwitch('mute-audio');
    if (process.env.JT_SOFTWARE === '1') { app.commandLine.appendSwitch('no-sandbox'); app.commandLine.appendSwitch('in-process-gpu'); app.commandLine.appendSwitch('use-angle', 'swiftshader'); }
    // agent runs get throwaway ASCII-named appData + userData under %TEMP% (no garbled sidecar dirs in the project)
    const scratch = path.join(os.tmpdir(), `jazztown-agent-appdata-${process.pid}`);
    try { fs.mkdirSync(scratch, { recursive: true }); app.setPath('appData', scratch); } catch (_) { /* userData below still isolates */ }
    const ud = path.join(os.tmpdir(), `jazztown-agent-userdata-${process.pid}`); try { fs.mkdirSync(ud, { recursive: true }); } catch (_) {}
    app.setPath('userData', ud);
}
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
if (!PROBE && !app.requestSingleInstanceLock()) app.quit();
else app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.woff2': 'font/woff2' };
const LISTEN_HOST = /(^|\.)(spotify\.com|soundcloud\.com|tidal\.com|apple\.com|amazon\.com|youtube\.com|itch\.io)$/i;
function resolveLive(pathname) {
    const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.join(LIVE, requested), rel = path.relative(LIVE, filePath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return filePath;
}
async function handleScheme(request) {
    const url = new URL(request.url);
    if (url.host !== 'app') return new Response('', { status: 403 });
    const filePath = resolveLive(decodeURIComponent(url.pathname || '/'));
    if (!filePath) return new Response('', { status: 403 });
    try {
        const resolved = fs.existsSync(filePath) && fs.statSync(filePath).isDirectory() ? path.join(filePath, 'index.html') : filePath;
        const onDisk = fs.existsSync(resolved) ? resolved : resolved.replace('app.asar', 'app.asar.unpacked');   // the Songbook lives beside the asar
        const res = await net.fetch(pathToFileURL(onDisk).toString());
        const type = MIME[path.extname(resolved).toLowerCase()]; if (!type) return res;
        const headers = new Headers(res.headers); headers.set('Content-Type', type);
        return new Response(res.body, { status: res.status, headers });
    } catch (_e) { return new Response('', { status: 404 }); }
}

// v3.01 the music bar's service buttons: open the search page in the system browser. https only, listening services
// only, one a second. The muted probe never spawns a browser: it records the page it would have opened.
const listened = []; let lastListenAt = 0;
ipcMain.handle('jt-open-listen', async (_e, raw, label) => {
    let u; try { u = new URL(String(raw)); } catch (_) { return { ok: false, reason: 'bad-url' }; }
    if (u.protocol !== 'https:' || !LISTEN_HOST.test(u.hostname)) return { ok: false, reason: 'not-a-listen-page' };
    const now = Date.now(); if (now - lastListenAt < 1000) return { ok: false, reason: 'slow-down' }; lastListenAt = now;
    if (PROBE) { listened.push({ url: u.href, label: String(label || '').slice(0, 40) }); return { ok: true, via: 'probe' }; }
    try { await shell.openExternal(u.href); return { ok: true, via: 'browser' }; } catch (e) { return { ok: false, reason: String(e && e.message || e).slice(0, 120) }; }
});

function createWindow() {
    const ses = session.fromPartition(PROBE ? 'jazztown-probe' : PARTITION);
    ses.protocol.handle(SCHEME, handleScheme);
    const icon = path.join(__dirname, 'icon.png');
    const win = new BrowserWindow({
        width: 1440, height: 900, minWidth: 960, minHeight: 600, backgroundColor: '#0e0b08', autoHideMenuBar: true, show: false,
        icon: fs.existsSync(icon) ? icon : undefined, title: 'JazzTown CityLifer',
        webPreferences: { preload: path.join(__dirname, 'preload.js'), nodeIntegration: false, contextIsolation: true, sandbox: true, session: ses, backgroundThrottling: false, offscreen: PROBE },
    });
    Menu.setApplicationMenu(null);
    win.once('ready-to-show', () => { if (!PROBE) win.show(); });
    win.webContents.setWindowOpenHandler(({ url }) => { try { if (LISTEN_HOST.test(new URL(url).hostname)) shell.openExternal(url); } catch { /* ignore */ } return { action: 'deny' }; });
    win.webContents.on('will-navigate', (ev, url) => { if (!String(url).startsWith(ORIGIN)) ev.preventDefault(); });
    win.webContents.on('before-input-event', (_e, input) => {
        if (input.type !== 'keyDown') return;
        if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
        if (input.key === 'F12' && !app.isPackaged) win.webContents.toggleDevTools();
    });
    if (PROBE) {
        const online = [];
        ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => { online.push(d.url); cb({ cancel: true }); });
        win.webContents.setFrameRate(30);
        win.webContents.on('did-finish-load', async () => {
            const report = await win.webContents.executeJavaScript(`new Promise((ok) => { const t0 = Date.now(); (function wait() {
                if (window.JT && window.jtGame && jtGame.city.pending === 0 && jtGame.life.cars.length) {
                    const d = JT.getDebugState(), sc = JT.selfCheck();
                    ok({ title: document.title, origin: location.origin, desk: !!window.jtDesktop, version: d.version, state: d.state, page: d.page, year: d.year, tris: d.city.tris, draws: d.renderer.calls, tracks: d.music.tracks, frameErrs: d.frameErrs, selfCheck: sc.ok, checks: sc.checks, ms: Date.now() - t0 });
                } else if (Date.now() - t0 > 60000) ok({ error: 'boot timeout' }); else setTimeout(wait, 200); })(); })`, true).catch((e) => ({ error: String(e) }));
            // one Songbook track, end to end: the unpacked Opus must stream and decode under the jazztown:// origin
            report.musicOpus = await win.webContents.executeJavaScript(`new Promise((ok) => {
                const m = jtGame.music, t = m.tracks.find((x) => x.file.endsWith('.opus')); m.unlocked = true; m.probe = false; m.pool = 'day'; m.play(t);
                setTimeout(() => { const el = m.active; ok({ src: (el.src || '').replace(/^.*\\/assets/, 'assets'), t: +(el.currentTime || 0).toFixed(2), dur: Number.isFinite(el.duration) ? Math.round(el.duration) : 'streaming', err: el.error && el.error.code }); }, 3500); })`, true).catch((e) => ({ error: String(e) }));
            // v3.01 the music bar's Spotify button, clicked for real: it must reach the host's openListen with an https
            // Spotify search for the playing track (the probe records it instead of opening a browser)
            report.listen = await win.webContents.executeJavaScript(`new Promise((ok) => { const b = document.querySelector('#music-hud button[data-svc="spotify"]'); if (!b) return ok({ error: 'no button' }); b.click(); setTimeout(() => ok({ ui: jtGame.ui.lastListen || null }), 600); })`, true).catch((e) => ({ error: String(e) }));
            report.listen.host = listened.slice(-1)[0] || null;
            report.appVersion = app.getVersion(); report.packaged = app.isPackaged; report.online = online.length;
            const listenOk = !!(report.listen && report.listen.host && /^https:\/\/open\.spotify\.com\/search\//.test(report.listen.host.url));
            const bad = report.error || !report.selfCheck || report.frameErrs || !(report.musicOpus && report.musicOpus.t > 0.5 && !report.musicOpus.err) || report.online || !listenOk;
            report.verdict = bad ? 'FAIL' : 'OK';
            if (process.env.JT_PROBE_REPORT) fs.writeFileSync(process.env.JT_PROBE_REPORT, 'PROBE ' + JSON.stringify(report) + '\n');
            process.stdout.write('PROBE ' + JSON.stringify(report) + '\n');
            app.exit(bad ? 1 : 0);
        });
    }
    win.loadURL(`${ORIGIN}/`);
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
