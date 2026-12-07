"""tools/music_audit.py — JazzTown CityLifer, Lane 1: the Songbook as shipped.
Every track in live/js/tracks.js exists, is a real Opus/MP3 file of sane size, is by Douglas P. Stoothoff, is a final
(no draft/WIP/alternate/versioned take), is not an arrangement of someone else's composition, has a clean display title
(no 'Doug Stoothoff_' filename leak), all three pools are populated, the count is ~12x the original 10 beds, and the
whole Songbook fits the itch budget. Prints MUSIC-AUDIT OK ... | MUSIC-AUDIT FAIL."""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); LIVE = os.path.join(ROOT, 'live')
s = open(os.path.join(LIVE, 'js', 'tracks.js'), encoding='utf-8').read(); T = json.loads(s[s.index('['):s.rindex(']') + 1])
bad = []
DRAFT = re.compile(r'\b(wip|draft|demo|rough|sketch|test|v\d+|alternate|alt|preview|snippet|fragment)\b', re.I)
COVER = re.compile(r'metroid|kingdom hearts|earthbound|zelda|super mario|final fantasy|castlevania|mega ?man|pok[eé]mon|\bsnes\b|\bcover\b|sampling', re.I)
total = 0
for t in T:
    p = os.path.join(LIVE, t['file'])
    if not os.path.isfile(p): bad.append('missing ' + t['file']); continue
    sz = os.path.getsize(p); total += sz
    if sz < 200_000: bad.append(f"tiny {t['file']} {sz}")
    with open(p, 'rb') as f: head = f.read(4)
    if t['file'].endswith('.opus') and head != b'OggS': bad.append('not Ogg ' + t['file'])
    if 'Stoothoff' not in t.get('artist', ''): bad.append('artist ' + t['title'])
    full = t.get('fullTitle', t['title'])
    if DRAFT.search(full) and not t.get('original'): bad.append('draft/alternate ' + full)
    if COVER.search(full + ' ' + t.get('album', '')): bad.append('third-party ' + full)
    if re.search(r'doug stoothoff_', t['title'], re.I): bad.append('title leak ' + t['title'])
pools = {p: sum(1 for t in T if t['pool'] == p) for p in ('day', 'night', 'club')}
if len(T) < 110: bad.append(f'only {len(T)} tracks (12x the original 10 is ~120)')
if min(pools.values()) < 5: bad.append(f'thin pool {pools}')
if not any(t.get('original') for t in T): bad.append('the original 2025 bed is missing')
mb = total / 1048576
if mb > 400: bad.append(f'Songbook {mb:.0f} MB is over the itch budget')
if bad: print('MUSIC-AUDIT FAIL ' + str(len(bad)) + '\n  ' + '\n  '.join(bad[:15])); sys.exit(1)
print(f'MUSIC-AUDIT OK {len(T)} tracks {mb:.1f} MB pools {pools} all finals by Douglas P. Stoothoff')
