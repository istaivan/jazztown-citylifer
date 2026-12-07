"""tools/build_music.py — JazzTown CityLifer v3.00 (Claude, 2026-12-02): the soundtrack, 12x the original 10 beds.

Douglas's direction: about 12:1 more tracks than the original 10, all by Douglas P. Stoothoff (ID3 artist), FINAL
versions only (never a draft), from "320 for COBY" (the 320 kbps final masters) first and OST-JAM after; Ogg Opus so
the itch build stays far under its 500 MB cap. The one original bed still on the Rosebud CDN ("Moonlit Roads",
night1) is kept as-is (MP3).

v3.01: the bed is named from the catalog (0741A "The Unlikeliness Sets The Boundary (Alpha Remaster)", byte-identical;
v3.00 called it "Moonlit Roads"), its catalog number is kept out of the selection, every track carries its catalog
number and year, and jam tails of every shape move from the title to the note (split_title).

Selection: Doug-only -> drop drafts (WIP/v1/v2/demo/rough/test/"Drafts" album/"- Copy") -> drop arrangements of
someone else's composition (game-OST covers, pop covers, sampling jams) and alternate/versioned takes -> one per piece
(an "Alpha Remaster" beats its original: it is the later final; COBY320 beats OST-JAM) -> rank by jazz/city fit, fill
deterministically to 119 -> pools: club (rags/blues/swing/club/cool...), night (night/moon/rain/noir/adagio...), day.
Files are named by a hash of the source path, so reruns reuse every earlier encode. Encodes no longer selected move
to _out/music_excluded (kept, never shipped). Writes live/assets/music/jt_*.opus and live/js/tracks.js.
Prints MUSIC-BUILD OK <n> tracks <MB>.
"""
import hashlib, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'live', 'assets', 'music')
SRCS = [('COBY320', r'C:/Users/exede/OneDrive/Desktop/SoundCloud tracks/320 for COBY'), ('OSTJAM', r'C:/Users/exede/OneDrive/Desktop/OST-JAM')]
DRAFT = re.compile(r'\b(wip|draft|demo|rough|sketch|test|v0|v1|v2|v3|old|early|preview|snippet|unmastered|unmixed|fragment)\b', re.I)
THIRD_PARTY = re.compile(r'metroid|kingdom hearts|earthbound|zelda|super mario|final fantasy|chrono|castlevania|mega ?man|pok[e\u00e9]mon|\bsnes\b|\bnes\b|xion|undertale|\bcover\b|sampling|william tell', re.I)
ALTERNATE = re.compile(r'alternate|\balt\b|\bv\d+\b|levelsfix|\((?:[^)]*\b(?:version|mix|edit|take|reprise|instrumental)\b[^)]*)\)', re.I)
JAM_TAIL = re.compile(r'\s*[-\u2013(]?\s*\b(?:submission|sub)\b\s+for\b.*$', re.I)
FIT = re.compile(r'jazz|swing|blues|noir|club|lounge|city|night|piano|sax|bebop|boogie|rag\b|ragtime|charleston|speak|cabaret|neon|street|avenue|metro|urban|deco|moon|midnight|trumpet|brass|cool|bop|downtown|skyline|bar\b|velvet|twilight|dusk|coolin|bangin|candy|rainy', re.I)
NIGHT = re.compile(r'night|nite|moon|midnight|rain|noir|dark|dusk|twilight|adagio|crepuscul|gloom|shadow|lost|wind|blues|cool|neon|star', re.I)
CLUB = re.compile(r'rag\b|ragtime|blues|swing|club|coolin|bangin|candy|bop|boogie|jazz|charleston|prowl|groove|funk|lounge|smooth|strut|shuffle|stomp', re.I)
TARGET = 119

def id3(path):
    try:
        with open(path, 'rb') as f:
            h = f.read(10)
            if h[:3] != b'ID3': return {}
            ver = h[3]; size = (h[6] << 21) | (h[7] << 14) | (h[8] << 7) | h[9]; data = f.read(size)
    except OSError:
        return {}
    out, i = {}, 0
    while i + 10 <= len(data):
        fid = data[i:i + 4].decode('latin1', 'replace')
        if not re.match(r'[A-Z0-9]{4}', fid): break
        fs = int.from_bytes(data[i + 4:i + 8], 'big') if ver < 4 else ((data[i + 4] << 21) | (data[i + 5] << 14) | (data[i + 6] << 7) | data[i + 7])
        body = data[i + 10:i + 10 + fs]; i += 10 + fs
        if fid in ('TPE1', 'TIT2', 'TALB', 'TPE2', 'TRCK', 'TYER', 'TDRC') and body:
            enc = body[0]
            try: txt = body[1:].decode({0: 'latin1', 1: 'utf-16', 2: 'utf-16-be', 3: 'utf-8'}.get(enc, 'latin1'), 'replace')
            except Exception: txt = ''
            out[fid] = txt.replace('\x00', ' / ').strip(' /')
    return out

def clean_title(t, fn):
    t = (t or os.path.splitext(fn)[0]).strip()
    return re.sub(r'^(?:\d+A?_?\s*)?Doug(?:las P\.?)? Stoothoff\s*[_\- ]+\s*', '', t)

# v3.01 jam tails: v3.00 trimmed only "... submission for ..."; the rest ("Impressions Comp Jam #1 hosted by ...", "for
# Spooky Tune Jam 2024 ...", "- First BHSA Music Jam ...", "(... Itch.IO submission ...)") now move to the note too. A
# trailing plain parenthetical such as "(Extended)" stays with the title.
JAM_PAREN = re.compile(r'\s*\(([^()]*\b(?:itch\.?io|submission|jam|hosted)\b[^()]*)\)', re.I)
JAM_TAILS = [JAM_TAIL,
             re.compile(r'\s+submission\b', re.I),
             re.compile(r"\s+for\s+(?:[\w&#'.]+\s+){0,4}?(?:jam|itch\.?io)\b", re.I),          # "for Spooky Tune Jam 2024 ..."
             re.compile(r"\s*[-–]\s+(?:[\w&#'.]+\s+){0,4}?(?:jam|itch\.?io)\b", re.I),     # "- First BHSA Music Jam ..." (a movement name after a dash stays)
             re.compile(r'\s+(?:\w+\s+){0,2}comp(?:o|etition)?\s+jam\b', re.I),
             re.compile(r'\s+hosted\s+by\b', re.I)]
KEEP_TAIL = re.compile(r'\s*(\([^()]*\))\s*$')

def split_title(title):
    """(shown title, note): the piece's name for the music bar, and the jam it was written for."""
    notes = []
    def paren(m): notes.append(m.group(1).strip()); return ''
    t = JAM_PAREN.sub(paren, title)
    starts = [m.start() for rx in JAM_TAILS for m in [rx.search(t)] if m]
    if starts:
        s = min(starts); head, tail = t[:s], t[s:]
        keep = KEEP_TAIL.search(tail)
        if keep and not re.search(r'itch|jam|submission|hosted', keep.group(1), re.I):
            tail = tail[:keep.start()]; head = head.rstrip() + ' ' + keep.group(1)
        notes.insert(0, tail.strip(' -–()'))
        t = head
    return (t.strip(' -–') or title), ' · '.join(n for n in notes if n)

# v3.01 the original 2025 night bed, named from the catalog. Douglas (2026-12-02): v3.00's "Moonlit Roads" is really
# "The Unlikeliness Sets The Boundary". The bed's bytes match 320 for COBY's 0741A master exactly, so its title, album
# and year are read from that file's ID3 (the fallback below is the same data, for machines without the catalog).
BED_FALLBACK = dict(title='The Unlikeliness Sets The Boundary (Alpha Remaster)', album='ErbEšrā', year='2024', catalog='0741A', key='cat:0741', verified='')

def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()

def bed_info(path):
    size, digest = os.path.getsize(path), None
    root = SRCS[0][1]
    if os.path.isdir(root):
        for fn in sorted(os.listdir(root)):
            p = os.path.join(root, fn)
            if not fn.lower().endswith('.mp3') or os.path.getsize(p) != size: continue
            digest = digest or md5_of(path)
            if md5_of(p) != digest: continue
            t = id3(p); cat = re.match(r'^(\d{3,4})(A?)_', fn)
            return dict(title=clean_title(t.get('TIT2', ''), fn), album=t.get('TALB', ''), year=(t.get('TYER') or t.get('TDRC') or '')[:4],
                        catalog=(cat.group(1) + cat.group(2)) if cat else '', key=('cat:' + cat.group(1)) if cat else None, verified=fn)
    return dict(BED_FALLBACK)

def old_key_of(title):   # the first pass's dedup key (used only to find its encodes)
    k = title.lower(); k = re.sub(r'\(alpha remaster\)|- copy|\bsubmission for\b.*$|\bsub\b.*$', '', k)
    return re.sub(r'[^a-z0-9]+', ' ', k).strip()

def key_of(title):       # one entry per piece, whatever its parenthetical
    k = re.sub(r'\([^)]*\)', '', title.lower())
    k = re.sub(r'- copy|\bsubmission for\b.*$|\bsub\b.*$', '', k)
    return re.sub(r'[^a-z0-9]+', ' ', k).strip()

cands, dropped = [], {'draft': 0, 'third_party': 0, 'alternate': 0}
for src, root in SRCS:
    for base, dirs, files in os.walk(root):
        if re.search(r'draft', base, re.I): continue
        for fn in files:
            if not fn.lower().endswith('.mp3') or re.search(r'- copy', fn, re.I): continue
            p = os.path.join(base, fn); t = id3(p)
            artist = (t.get('TPE1', '') + ' ' + t.get('TPE2', '')).lower()
            if 'stoothoff' not in artist: continue
            title = clean_title(t.get('TIT2', ''), fn); album = t.get('TALB', '')
            if DRAFT.search(fn + ' ' + title) or re.search(r'draft', album, re.I): dropped['draft'] += 1; continue
            if THIRD_PARTY.search(fn + ' ' + title + ' ' + album): dropped['third_party'] += 1; continue
            if ALTERNATE.search(title): dropped['alternate'] += 1; continue
            remaster = bool(re.search(r'alpha remaster', title + fn, re.I))
            text = fn + ' ' + title + ' ' + album
            cat = re.match(r'^(\d{3,4})A?_', fn)   # Doug's catalog number: 0707 and 0707A are one piece, whatever the ID3 titles say
            cands.append(dict(path=p, src=src, title=title, album=album, remaster=remaster, key=('cat:' + cat.group(1)) if cat else key_of(title),
                              fit=len(FIT.findall(text)), mb=os.path.getsize(p) / 1048576,
                              catalog=(cat.group(1) + ('A' if re.match(r'^\d{3,4}A_', fn) else '')) if cat else '',
                              year=(t.get('TYER') or t.get('TDRC') or '')[:4]))
night1 = os.path.join(OUT, 'music_night1.mp3')
BED = bed_info(night1) if os.path.isfile(night1) else None
best = {}
for c in cands:
    k = c['key']; b = best.get(k)
    rank = (c['remaster'], c['src'] == 'COBY320', c['mb'])
    if not b or rank > (b['remaster'], b['src'] == 'COBY320', b['mb']): best[k] = c
if BED and BED.get('key'): best.pop(BED['key'], None)   # v3.01: the bed is already in the Songbook; never twice
pool = [c for c in best.values() if 1.0 <= c['mb'] <= 22]
pool.sort(key=lambda c: (-c['fit'], hashlib.md5(c['key'].encode()).hexdigest()))
chosen = pool[:TARGET]
os.makedirs(OUT, exist_ok=True)
tracks = []
prev = {}
tj = os.path.join(ROOT, 'live', 'js', 'tracks.js')
if os.path.isfile(tj):
    try:
        t0 = open(tj, encoding='utf-8').read()
        prev = {old_key_of(t.get('fullTitle', t['title'])): t['file'] for t in json.loads(t0[t0.index('['):t0.rindex(']') + 1]) if t['id'].startswith('jt_')}
    except Exception:
        prev = {}
if BED:   # v3.00 called it 'Moonlit Roads' (album 'JazzTown CityLifer (original 2025 bed)'); v3.01 names it from the catalog
    tracks.append(dict(id='orig_night1', file='assets/music/music_night1.mp3', title=BED['title'], fullTitle=BED['title'], note='the original 2025 night bed', album=BED['album'],
                       artist='Douglas P. Stoothoff', pool='night', original=True, catalog=BED['catalog'], year=BED['year'], source='COBY320',
                       remaster=bool(re.search(r'alpha remaster', BED['title'], re.I)), verified=BED['verified'] or 'fallback (catalog not on this machine)'))
    print('BED %s -> "%s" (%s, %s) %s' % ('music_night1.mp3', BED['title'], BED['album'], BED['year'], ('byte-identical to ' + BED['verified']) if BED['verified'] else 'fallback data'))
n, reused, encoded = len(chosen), 0, 0
for i, c in enumerate(chosen):
    fid = 'jt_' + hashlib.md5(c['path'].encode('utf-8')).hexdigest()[:10]
    dst = os.path.join(OUT, fid + '.opus')
    old = prev.get(old_key_of(c['title']))
    if old and not os.path.isfile(dst) and os.path.isfile(os.path.join(ROOT, 'live', old)):
        os.replace(os.path.join(ROOT, 'live', old), dst); reused += 1
    if not os.path.isfile(dst) or os.path.getsize(dst) < 20000:
        r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', c['path'], '-vn', '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', '64k', '-vbr', 'on', '-ac', '2', dst], capture_output=True, text=True)
        if r.returncode != 0 or not os.path.isfile(dst):
            print('SKIP', c['title'][:50], r.stderr[:120]); continue
        encoded += 1
    text = c['title'] + ' ' + c['album']
    pl = 'club' if CLUB.search(text) else ('night' if NIGHT.search(text) else ('night' if i % 2 else 'day'))
    shown, note = split_title(c['title'])   # v3.01 (v3.00: JAM_TAIL only)
    tracks.append(dict(id=fid, file='assets/music/' + fid + '.opus', title=shown, fullTitle=c['title'], note=note,
                       album=c['album'], artist='Douglas P. Stoothoff', pool=pl, source=c['src'], remaster=c['remaster'], catalog=c['catalog'], year=c['year']))
    print('[%d/%d] %s -> %s (%s)' % (i + 1, n, shown[:48], fid, pl), flush=True)
VER = re.search(r"VERSION = '([\d.]+)'", open(os.path.join(ROOT, 'live', 'js', 'sim.js'), encoding='utf-8').read()).group(1)
js = ('// tracks.js — generated by tools/build_music.py (JazzTown CityLifer v' + VER + '). Douglas P. Stoothoff, final versions only.\n'
      'export const TRACKS = ' + json.dumps(tracks, ensure_ascii=False, indent=0) + ';\n')
open(tj, 'w', encoding='utf-8').write(js)
keep = {os.path.basename(t['file']) for t in tracks}
xd = os.path.join(ROOT, '_out', 'music_excluded'); moved = 0
for fn in os.listdir(OUT):
    if fn.startswith('jt_') and fn.endswith('.opus') and fn not in keep:
        os.makedirs(xd, exist_ok=True); os.replace(os.path.join(OUT, fn), os.path.join(xd, fn)); moved += 1
mb = sum(os.path.getsize(os.path.join(ROOT, 'live', t['file'])) for t in tracks) / 1048576
pools = {p: sum(1 for t in tracks if t['pool'] == p) for p in ('day', 'night', 'club')}
print('MUSIC-EXCLUDED moved %d encodes no longer selected to _out/music_excluded' % moved)
print('MUSIC-BUILD OK %d tracks %.1f MB pools %s (candidates %d, unique finals %d, dropped %s, reused %d, encoded %d)' % (len(tracks), mb, pools, len(cands), len(best), dropped, reused, encoded))
