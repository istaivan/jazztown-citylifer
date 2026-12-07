// tools/offline_check.mjs — JazzTown CityLifer, Lane 1: live/ must run with no network (itch iframe, Steam, the EXE).
// No http(s) in any import, src, href, fetch() or url() in live/ outside vendor/, except the music bar's search-link
// templates in js/music.js (copied to the clipboard, never fetched). Prints OFFLINE OK | OFFLINE FAIL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const LIVE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'live'), bad = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'vendor' || e.name === 'assets' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const files = walk(LIVE).filter((f) => /\.(js|html|css|json)$/.test(f));
for (const f of files) {
    const rel = path.relative(LIVE, f).split(path.sep).join('/'), src = fs.readFileSync(f, 'utf8');
    src.split(/\r?\n/).forEach((line, i) => {
        if (!/https?:\/\//.test(line)) return;
        if (rel === 'js/music.js' && line.includes("url: (q) => 'https://")) return;   // search-link templates (clipboard only)
        if (/^\s*(\/\/|\*|<!--)/.test(line)) return;
        bad.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
}
if (bad.length) { console.log('OFFLINE FAIL ' + bad.length + '\n  ' + bad.slice(0, 12).join('\n  ')); process.exit(1); }
console.log(`OFFLINE OK ${files.length} files, no network references outside the music bar's search links`);
