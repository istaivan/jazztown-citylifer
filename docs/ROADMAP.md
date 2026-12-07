# JazzTown CityLifer — roadmap (the work queue after v3.00)

The breadcrumb for the next agent: read BATCH_NOTE_v3.00.md first, then this. Harness: `tools/battery.mjs` (inside one
gentle envelope), ship: `tools/ship.mjs` (needs a green full battery receipt), promo: `tools/record_take.mjs`.

## v3.01 (shipped 2026-12-02 — BATCH_NOTE_v3.01.md)
- Done: the Total War map camera (wheel-button turn + tilt, right-button slide, R/F tilt), the music bar's service
  buttons open the browser (EXE: shell.openExternal), the 2025 bed named from the catalog (0741A), and the three known
  v3.00 items (tower toast guard, jam-title tails, probe duration label).

## v3.02 candidates (small, high value)
- Camera: edge-of-screen scrolling on the map (Total War's other habit, off by default); a "fly to" double-click.
- The Songbook page: show each track's catalog number (0741A) beside its album; the data is in tracks.js since v3.01.

## v3.01 candidates (kept for the record; the rest carry forward)
- FIRST: the three known items in BATCH_NOTE_v3.00.md (tower toast guard, jam-title tails, probe duration label). (done in v3.01)
- The river: riverboats on the water (a sternwheeler in the 1910s–30s, excursion boats later) and a levee pier.
- Weather: rain nights (wet streets, umbrellas on the walkers) and snow in January.
- Club interiors: step through a club door at night into a small room with the house band and a bar.
- Talking: give a few named regulars (the doorman at the Blue Note, the newsboy, the old cornet player) recurring lines
  that follow the century, so the street remembers.
- Mayor's map: a demand/land-value heat overlay toggle; a "district" brush (3×2 lots at once).

## Larger
- The 2.10 "jazz_kernel + CitySim.js dual-path" plan: a wasm twin of sim.js (C or Zig) checked byte-for-byte against
  the JS self-check, like FOTF's grafts.
- L3 UE5 migration (the 2.10 ledger's "L3 UE" line): the decade tables, sim and model recipes as data tables.
- Photoreal portraits of the Hall of Mayors (imagegen), and decade newspapers with period illustrations.

## Standing rules
- Every model change: `node --import ./tools/three_hook.mjs tools/model_census.mjs` must print CENSUS OK.
- Every Songbook change: `python tools/build_music.py` (final versions by Douglas P. Stoothoff only; no covers, no
  alternates), then `python tools/music_audit.py`.
- Never delete older zips, EXEs or promo takes; additive only.
