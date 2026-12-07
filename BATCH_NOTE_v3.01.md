# JazzTown CityLifer — BATCH NOTE v3.01 (the Total War camera, the real listen buttons, the bed's true name; Claude, 2026-12-02)

Read this first after any compaction, then BATCH_NOTE_v3.00.md (the modernization, kept as written). Every request is
tracked here.

## Douglas's requests (this pass)
1. "The 'roads' track that is part of 'original 2025 set' is actually The Unlikeliness Sets The Boundary from douglas p.
   stoothoff, so you can use that data in the music database." ✔
   - v3.00's "Moonlit Roads" (live/assets/music/music_night1.mp3, the one 2025 bed still on the Rosebud CDN) is
     byte-identical (md5 7bf7d40a…) to 320 for COBY's `0741A_Doug Stoothoff_The Unlikeliness Sets The Boundary (Alpha
     Remaster).mp3`. tools/build_music.py now finds the bed in the catalog by size + md5 and takes its ID3: title "The
     Unlikeliness Sets The Boundary (Alpha Remaster)", album ErbEšrā, 2024, catalog 0741A (fallback data when the catalog
     is not on the machine). Catalog 0741 is kept out of the selection so the piece is never in the Songbook twice.
   - Every Songbook entry now carries its catalog number and year. Selection unchanged: same 120 ids, files and pools;
     0 encodes; MUSIC-AUDIT OK.
2. "More critically we need mouse-down view rotation in 3D just like doing it in Medieval Total War." ✔
   - Total War's camera (Total War Academy: hold the mousewheel and move the mouse to rotate the camera in any
     direction; Medieval II binds Q/E rotate and R/F rotate up/down). The Mayor's map now TURNS and TILTS: hold the
     WHEEL BUTTON and move the mouse (or ALT + any button); Q E turn, R F tilt. The tilt runs from 12.6 degrees (the
     skyline on the horizon) to 85 degrees (straight down); v3.00's fixed view is the default (MAP_PITCH0). The camera
     stays over the roofs (roofClear: storeys x FLOOR x 1.25 + 3.5, landmarks 24): it rises at once and settles gently.
     Zoom now reaches 8 (v3.00: 18) for street-level sweeps.
   - On foot, any held button turns and tilts the camera around the Mayor (as v3.00, now with the wheel button and
     pointer capture, so a drag that crosses the HUD keeps turning).
3. "And probably the mouse drag translation similarly added as well." ✔
   - Hold the RIGHT BUTTON and drag to slide the map (or SHIFT/CTRL + drag, or the LEFT button when no zone tool is
     picked: click the lit tool again to put it down). The street grabbed at mouse-down stays under the cursor (raycast
     grab; near the horizon it falls back to a zoom-scaled screen slide). The left button still paints zones.
4. "We note the URL buttons fail to actually externally spawn the music sites in the browser." ✔
   - v3.00 copied a search link (the 1.97 behaviour). v3.01 OPENS it: in the EXE through `jtDesktop.openListen` ->
     IPC `jt-open-listen` -> `shell.openExternal` (https only, the six listening services only, one a second; the muted
     probe records instead of opening); in a browser a new tab in the same click (copy fallback if an embed blocks it).
     Searches drop parentheticals ("(Alpha Remaster)") so the services find the piece.
5. "And so in the foregoing work that and do a full version ship like normal." -> battery, promo take, ship below.
6. "When you shuffle while on the track list specific splash screen the pointer doesn't move down to the row where that
   new track is." ✔
   - v3.00 drew the Songbook's ♪ and gold row once, when the page rendered. v3.01 rows carry their track id and
     `UI.markSongbook()` runs on every track start (the music bar's listener): the ♪ and the gold row move to the
     playing track and the list scrolls to centre it (it also opens centred on it).
   - The shuffle button now deals a new track the moment shuffle is switched on (Riders' shuffle plays at once; v3.00
     only flipped a mode, so nothing visible happened). Off keeps the playing track.
   - Found on the way (screenshot): the now-playing card called ANY track played on the title "the original 2025 night
     bed", and printed that twice for the real bed. It now labels the track itself, plus its catalog number (№ 0741A).
   - Gate: smoke_jt's Songbook section (open the page, jump to track 116, press the real shuffle button: exactly one
     marked row, it is the playing track, it is inside the page's visible box, the list scrolled). Dev probe: track 116
     scrollTop 2493, shuffle and next each moved the mark, 0 frame errors.

## The three known v3.01 items from the v3.00 ship (done)
- The "A N-storey tower tops out" toast checks the EFFECTIVE speed (the demo dash's speedOverride too).
- Jam tails of every shape move from the title to the note (split_title): "Impressions Comp Jam #1 hosted by ...",
  "for Spooky Tune Jam 2024 ...", "- First BHSA Music Jam ...", "(... Itch.IO submission ...)"; "(Extended)" stays.
  Seven titles changed (diffed against v3.00); "Palimpsest of Fallen Hegemony 02 - Halcyon Serenity" keeps its
  movement name (a first, looser dash rule ate it; caught by the diff and tightened).
- The EXE probe labels a streamed Opus "streaming" instead of "of null"; it now also clicks the Spotify button and
  requires the host to receive an https Spotify search (listen gate).

## Gates added
- smoke_jt: a mouse section by REAL CDP input (Input.dispatchMouseEvent): wheel-button turn + tilt (no painting),
  ALT + drag turn, right-button slide with the grabbed street under the cursor (slip < 2.5), left slide with no tool,
  left click paints an on-screen empty lot (elementFromPoint must be the canvas: the HUD covers the top left), R tilt,
  wheel zoom, the lowest tilt above the roofs, on-foot drag turn, the Spotify button opens a Spotify search tab;
  writes _out/smoke/smoke_tilt_low.jpg.
- EXE probe: the listen gate (above). ship.mjs accepts package MAJOR.0.MINOR (3.01 -> 3.0.1, the shelf convention).
- New terms start with v3.00's map framing (a demo's tilt never carries into a player's game).

## Evidence (this pass)
- Dev smoke #1: every mouse check green except the paint click (it landed on the HUD: a harness bug, fixed with
  elementFromPoint); turn yaw -0.60 / tilt -0.24, slide 16.4 units with 0.00 slip, roof margin 14.5 at the lowest tilt.

- Battery pass 1 (before request 6): BATTERY DONE 9 ok / 0 not — kept as _out/battery-v3.01-pass1-pre-songbook; the
  Songbook fix changed live/, so the ship rests on pass 2.

## Shipped (2026-12-02, verified)
- Battery pass 2: **BATTERY DONE 9 ok / 0 not** (GENTLE-OK 318 s, peak 1.65 GB). smoke_jt checks [] with the mouse and
  Songbook sections; DRY=1 GATE PASS (2020, 12 decades, 16 Clarions, Hall). Gentle releases this pass: 6.8 -> 16.5 GB
  and 16.2 -> 18.3 GB (pass 1), 15.6 -> 18.4 GB and 16.8 -> 18.4 GB (pass 2).
- Promo take 1: **PACK PASS** — 16:9 39 MB / 4:3 38.96 MB (300 s each), 45 store images, chapters + cue sheet (the title
  cue names the bed "The Unlikeliness Sets The Boundary (Alpha Remaster)"); 9,000 frames in 1,498 s; contact sheet
  inspected (the Total War tilt over the 1950s skyline, no stacked tower toasts).
- Ship: **SHIP DONE v3.01: 5 artifacts in 5.8 min (9/9)** — itch 210.5 MB, FULL 210.8 MB, ARCHIVE_FULL 458.3 MB (carries
  promo/v3.00 and promo/v3.01), win-unpacked depot 397.4 MB, JazzTownCityLifer-v3.0.1-win64.exe 308.3 MB (root copy
  built 12:54). EXE probe: jazztown://app, selfCheck true, 120 tracks, an Opus track played 2.92 s ("streaming"), the
  Spotify button reached the host as an https Spotify search, 0 network requests. Receipt + sha256:
  _out/ship-v3.01/SHIP_RECEIPT.json. Every v3.00 artifact kept beside them.
- This note's Shipped section and promo/PLAYTHROUGH_LEARNINGS.md's v3.01 entry were written after the zips were sealed
  (they live in the project folder; the next ship's ARCHIVE_FULL carries them).
