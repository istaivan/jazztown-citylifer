"""tools/package_jt_zips.py — JazzTown CityLifer: the three source zips (the fourth, -win-unpacked, is the ship's depot step).

  jazztown-citylifer-v<U>-itch.zip          live/ at the zip root (index.html first) + docs/  — the only one bound by itch limits
  jazztown-citylifer-v<U>_FULL.zip          the whole project source: live, desktop, tools, docs, origin, notes, package.json
  jazztown-citylifer-v<U>_ARCHIVE_FULL.zip  everything, extravagantly: FULL + promo/ + battery receipts + boot shots
Never zipped: node_modules, dist-desktop, older zips, and _out/music_excluded (covers and alternates are not ours to ship).
Media (opus/mp3/jpg/png/mp4) is STORED, text DEFLATED. Writes docs/CREDITS.md from the shipped Songbook first.
Every older zip is kept. Prints ZIPS OK <name> <MB> ... | ZIPS FAIL."""
import json, os, re, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VER = re.search(r"VERSION = '([\d.]+)'", open(os.path.join(ROOT, 'live', 'js', 'sim.js'), encoding='utf-8').read()).group(1)
U = VER.replace('.', '_'); SLUG = 'jazztown-citylifer'
STORE = {'.opus', '.mp3', '.ogg', '.jpg', '.jpeg', '.png', '.mp4', '.zip', '.webp', '.ico', '.wasm'}
SKIP_DIRS = {'node_modules', 'dist-desktop', '.git', '__pycache__'}

def credits():
    s = open(os.path.join(ROOT, 'live', 'js', 'tracks.js'), encoding='utf-8').read(); T = json.loads(s[s.index('['):s.rindex(']') + 1])
    lines = ['# JazzTown CityLifer — credits', '', f'Version {VER}. Copyright © 2025, 2026 Douglas P. Stoothoff.', '',
             '## Design, code direction, music', 'Douglas P. Stoothoff. Originally made on Rosebud AI (2025, v1.00–2.00); v3.00 rebuilt offline with Claude (Anthropic).', '',
             f'## The JazzTown Songbook — {len(T)} tracks by Douglas P. Stoothoff (final versions only)', '',
             '| # | Title | Album | Pool |', '|---|---|---|---|']
    for i, t in enumerate(T, 1): lines.append(f"| {i} | {t['title'].replace('|', '/')} | {(t.get('album') or '').replace('|', '/')} | {t['pool']} |")
    lines += ['', '## Third-party code', 'three.js r160 — MIT License, Copyright © 2010–2023 three.js authors (live/vendor/three.module.min.js). See THIRD_PARTY.md.', '']
    open(os.path.join(ROOT, 'docs', 'CREDITS.md'), 'w', encoding='utf-8').write('\n'.join(lines))

def add_tree(z, base, arc_prefix, skip=lambda rel: False):
    n = 0
    for d, dirs, files in os.walk(base):
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS)
        for fn in sorted(files):
            p = os.path.join(d, fn); rel = os.path.relpath(p, base).replace('\\', '/')
            if skip(rel): continue
            arc = (arc_prefix + '/' + rel) if arc_prefix else rel
            z.write(p, arc, compress_type=zipfile.ZIP_STORED if os.path.splitext(fn)[1].lower() in STORE else zipfile.ZIP_DEFLATED); n += 1
    return n

def is_zip_artifact(rel): return re.match(r'^[^/]+\.(zip|exe)$', rel) is not None

def main():
    os.makedirs(os.path.join(ROOT, 'docs'), exist_ok=True); credits()
    out = []
    itch = os.path.join(ROOT, f'{SLUG}-v{U}-itch.zip')
    with zipfile.ZipFile(itch, 'w') as z:
        z.write(os.path.join(ROOT, 'live', 'index.html'), 'index.html', compress_type=zipfile.ZIP_DEFLATED)
        n = add_tree(z, os.path.join(ROOT, 'live'), '', skip=lambda r: r == 'index.html') + 1
        n += add_tree(z, os.path.join(ROOT, 'docs'), 'docs')
    out.append((itch, n))
    def full_skip(rel):
        top = rel.split('/')[0]
        return top in ('_out', 'promo') or is_zip_artifact(rel)
    full = os.path.join(ROOT, f'{SLUG}-v{U}_FULL.zip')
    with zipfile.ZipFile(full, 'w') as z: n = add_tree(z, ROOT, f'{SLUG}-v{U}', skip=full_skip)
    out.append((full, n))
    def arch_skip(rel):
        return is_zip_artifact(rel) or rel.startswith('_out/music_excluded/') or rel.startswith('_out/storeart-') and rel.endswith('.wav')
    arch = os.path.join(ROOT, f'{SLUG}-v{U}_ARCHIVE_FULL.zip')
    with zipfile.ZipFile(arch, 'w') as z: n = add_tree(z, ROOT, f'{SLUG}-v{U}', skip=arch_skip)
    out.append((arch, n))
    bad = []
    with zipfile.ZipFile(itch) as z:
        names = set(z.namelist())
        for need in ('index.html', 'js/main.js', 'vendor/three.module.min.js', 'js/tracks.js', 'docs/CREDITS.md'):
            if need not in names: bad.append('itch zip lacks ' + need)
        if sum(1 for n in names if n.endswith('.opus')) < 110: bad.append('itch zip lacks the Songbook')
    if os.path.getsize(itch) > 500 * 1048576: bad.append('itch zip over 500 MB')
    if bad: print('ZIPS FAIL ' + '; '.join(bad)); sys.exit(1)
    print('ZIPS OK ' + ' · '.join(f'{os.path.basename(p)} {os.path.getsize(p) / 1048576:.1f} MB ({n} files)' for p, n in out))

if __name__ == '__main__': main()
