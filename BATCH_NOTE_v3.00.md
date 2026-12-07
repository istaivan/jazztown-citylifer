# JazzTown CityLifer — BATCH NOTE v3.00 (the modernization and uplift; Claude, 2026-12-02)

Read this first after any compaction. The ledger for this project; every request is tracked here.

## Douglas's requests (this pass)
1. Modernize JazzTown CityLifer like the other shelf modernizations, reading the codebase carefully: "barely a game",
   grand plans barely realized — add "like 80% of the game that wasn't there yet", keep the premise. ✔
2. "Extensively update and make more detailed the 3D models" — at least to the low-poly, super-detailed standard of the
   highest-detail ships in Flight of the Flightless (spiritual guide). ✔ (gated: tools/model_census.mjs)
3. The 2.10 folder "won't be there. Do your best." ✔ (rebuilt from the 2.00 POLYHEDRA source + the 2.10 ledger line)
4. Music: the entirety of OST-JAM and "320 for COBY" are available as long as they are by Douglas P. Stoothoff; FINAL
   versions only, never drafts; ~12:1 the original track count; stay under budget with Ogg/Opus. ✔ 120 tracks, 210 MB
5. The full music display system, splash screen, explanations and tutorials flow parallel to Riders of the Nine Planes,
   matching JazzTown's plot and aesthetic — including the line count. ✔
6. Chatty harness and ship checklists with (X/Y) in chat; all four zips + the Windows Electron EXE + the full promo
   folder. (see Ship and Promo below)

## Systems analysis back through the versions (sources: D:\MysticAdventure Texts\JAZZTOWN CITYLIFER *.txt, the
## Downloads 1.00–1.97 zips; the project folder itself was lost — the shelf doorway pointed at nothing)
| Version | What it was | Kept in 3.00 as |
|---|---|---|
| 1.00–1.80 (2025, Rosebud AI, React + three.js) | a walkable grid city 1910→2020; buildings, sims, cars, lamps restyled each decade; day/night with ten Rosebud music beds; bird view (B); help (H) | the premise, the decade table (eras.js), B/H/SPACE, the title's colour-cycling HUD, the day/night beds |
| 1.93–1.97 | night sky (stars, planets, galaxies, fireflies), music HUD with copy-URL buttons, ChatManager (LLM chat with citizens through Rosebud's window.parent bridge), ImageGenerator | the night sky (sky.js), the music bar's service buttons, street talk (voices.js — offline, state-aware) |
| 2.00 "Polyhedra" | models rebuilt from polyhedra: one extruded polygon per block, a sphere car, cone people; 1 real second = 1 game minute (a decade could never be lived) | nothing of the models; the time scale replaced (one city month = one day/night) |
| 2.10 "Passive Metro" (ledger only, lost) | R/C/I/J zones, tax + services, happiness + jazz culture, height growth, a monthly budget, MAYOR RATING ★★★ | all of it, in sim.js, testable headless |

How AI changed since: 2025's Rosebud build leaned on a hosted LLM bridge and CDN imports; 3.00 is offline, vendored,
module-graph-checked, census-gated, smoke-tested over a whole century in a real browser, and filmed by its own demo.

## What v3.00 is
- **The city sim (live/js/sim.js, pure, Node-testable):** 384 lots on an 8×8 grid, three landmarks (City Hall, Union
  Station, Bandstand Park); zones R/C/I/J; demand from a workforce job mix that turns post-industrial after 1970;
  construction sites that rise storey by storey; redevelopment into the new decade's style; land value (park, clubs,
  factories); tax 0–20% and five services 0–150%; happiness, crime (Prohibition), JAZZ CULTURE; upkeep per storey;
  debt interest; 16 decade events (the Clarion); the Mayor Rating (stars by halves); 14 Keys to the City; the Hall of
  Mayors; saves. A century self-check runs in ~0.4 s.
- **The models (live/js/models.js), FOTF-HD standard:** rounded/chamfered parts (roundedBox), five facade families
  (brick with sills/lintels/keystones/muntins/pilasters/belt courses; deco piers and spandrels; moderne ribbon windows,
  eyebrow ledges and a glass-block stair tower; brutalist egg-crate fins and ledges; glass curtain walls with mullions
  and spandrels), setbacks, cornices with dentils and brackets, ziggurats and spires, parapet rings, rooftop greebles
  (water towers with hoops and ladders, HVAC, chimneys, vents, bulkheads, antennas), fire escapes, stoops with railings,
  window boxes, striped awnings, club marquees with chaser bulbs, neon, blade signs and velvet ropes; factories with
  sawtooth roofs, stacks and loading docks; scaffolds and lattice tower cranes; City Hall (colonnade, pediment, ribbed
  dome, clock faces, flag), Union Station (barrel vault, arched window, clock tower), the park (fountain, bandstand);
  nine decade cars (Model-T runabout with spoked whitewalls and an aooga horn → tailfins → EVs, taxis), the streetcar,
  articulated sims in decade clothes and hats, a six-piece band with real instruments; lamps by decade, traffic
  lights, hydrants, mailboxes, newsstands, phone booths, telegraph poles, catenary, a steel truss bridge.
  Census (every model, every decade): buildings 177–526 parts / 5–10 draws; cars 41–76 parts; sims 31–40.
- **Rendering economy:** per-material merging, number keys as vertex/instance colours, every plain cuboid part as an
  instance of one unit box, 2×2-block chunks rebuilt only when a lot changes, signs from one canvas atlas, shadow map
  every other frame with small parts not casting. The 1928 showcase city: 1.74 M triangles in ~220 city draws.
- **Life:** cars on a right-hand lane graph with traffic lights and following distance (horns), the streetcar with
  stops and bell (it stops for the Mayor), sidewalk walkers who cross at corners, club crowds and doormen after dark,
  the band on the bandstand.
- **The Riders-parallel front end (ui.js):** a 17-page splash deck — title, two story pages, five tutorials each with a
  LIVE demonstration behind the page (street, map, treasury, club, the decades re-skinning the whole city), commands,
  the decades table, the chronicle, the Songbook, Keys, the Hall of Mayors, two dev pages and THE TALLY (line count from
  tools/linecount.py). The music bar (Riders' #music-hud in JazzTown brass): ♪ title ♪, album, pool chip, service
  search-link buttons, next, shuffle, mute, MUS/SFX sliders, the marquee roll; a now-playing card.
- **The Songbook (tools/build_music.py):** 120 tracks — 110 from "320 for COBY", 9 from OST-JAM, plus "Moonlit Roads"
  (the one original 2025 bed still on the Rosebud CDN). Drafts (382), third-party arrangements (40: game-OST and pop
  covers, a sampling jam) and alternate/versioned takes (79) excluded; one per piece by Doug's catalog number (an Alpha
  Remaster beats its original). Opus 64 kb/s. Pools: day 50, night 60, club 10.

## Evidence (this pass)
- Battery v3.00: see _out/battery-v3.00/SUMMARY (esm_check, model_census, sim_check, music_audit, offline_check,
  linecount; boot_probe, smoke_jt, playthrough_dry).
- smoke_jt: the century in ~40 s — 16 Clarions, 8 Keys, Hall signed, saveRound true, frameErrs 0, pools title/night/club.
- Boot probe shots: _out/boot/*.jpg (title, tutorials, street day/night, the map, 1950s and 2000s restyles).

## Fixed during the pass (honest list)
- fx.jazzBoost uninitialised → NaN books in month 1 (the self-check caught it).
- Commercial demand capped at 16% of population → 17–29% unemployment, no growth past 10 storeys; rebalanced to a
  workforce job mix + per-storey upkeep (skyline now reaches 34 storeys by 2020).
- Flat roofs drawn as a full-width cap slab (teal/white roofs) → parapet ring + tar deck.
- Club demo camera inside the opposite building; walk camera sinking into props → boom collision.
- Night too dark / shop glass blown out; shadows cast by every sill (title 21 fps → 48).
- The club set held back by the 30 s floor → entering a club is immediate; leaving waits.
- Track titles leaking "Doug Stoothoff_" from filenames; a remaster and its original both selected (catalog dedup).
- Heredoc backslash collapse (twice) → patch files written with the Write tool.

## Ship and promo
- Ship: tools/ship.mjs (9 steps). Artifacts at the project root: jazztown-citylifer-v3_00-itch.zip, _FULL.zip,
  _ARCHIVE_FULL.zip, -win-unpacked.zip (Steam depot), JazzTownCityLifer-v3.0.0-win64.exe. Receipt:
  _out/ship-v3.00/SHIP_RECEIPT.json.
- Promo: tools/record_take.mjs → promo/v3.00/ (16:9 + 4:3 MP4, 45 store images, chapters, soundtrack cue sheet);
  learnings in promo/PLAYTHROUGH_LEARNINGS.md.

## Shipped (2026-12-02, verified)
- Battery v3.00: **BATTERY DONE 9 ok / 0 not** (esm_check, model_census, sim_check, music_audit, offline_check, linecount,
  boot_probe, smoke_jt, playthrough_dry); gentle releases 6.4 -> 15.2 GB (pre-lane2) and 16.3 -> 18.2 GB (post-smoke).
- Ship: **SHIP DONE v3.00: 5 artifacts in 7.5 min (9/9)** — itch 210.5 MB, FULL 210.8 MB, ARCHIVE_FULL 335.1 MB
  (re-zipped after the promo so it carries promo/v3.00), win-unpacked depot 397.3 MB, JazzTownCityLifer-v3.0.0-win64.exe
  308.3 MB (root copy = this build, 04:54). EXE probe: jazztown://app, selfCheck true, 120 tracks, an Opus track
  streamed and played under the app origin, 0 network requests. Receipt + sha256: _out/ship-v3.00/SHIP_RECEIPT.json.
- Promo take 1: **PACK PASS** — 16:9 39 MB / 4:3 38.97 MB, 300 s each, 45 store images, chapters + soundtrack cue
  sheet; the century 1910 -> 2020 (12 decades, 16 Clarions, the Hall signed). Contact sheet inspected.

## Known (v3.01, found in the promo contact sheet / probe — not changed after the ship)
- The "A N-storey tower tops out" toast checks `speedIdx` (the menu speed), not the demo's `speedOverride`, so it
  stacks during the decade dash. Guard on the effective speed.
- Jam tails other than "submission for ..." stay in track titles ("... Impressions Comp Jam #1 hosted by ...").
- The EXE probe prints "of null" for a streamed Opus's duration (Infinity); label it "streaming".

## Next (roadmap: docs/ROADMAP.md)
