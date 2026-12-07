# JazzTown CityLifer — playthrough learnings (the DPS Playthrough Utility, take by take)

## v3.00 take 1 (2026-12-02, Claude)

**The player.** The game's own DemoMayor (live/js/demo.js) is the pilot: five deck pages (title, the River Town, a
Century in Swing, After Hours and the Turning Decades — both tutorials with their live demonstrations), taking office,
walking Main Street to the park, two street conversations, the Mayor's map zoning 18 lots (R, C and four jazz clubs),
the Treasury (tax to 8.5%, culture 130%, police 120%), a build-up at 64x from the map, a club after dark (the club set),
then the decade dash 1910 -> 2020 with every Clarion folded after a beat and the camera cycling skyline / map / orbit /
street / club / river, the finale and signing the Hall of Mayors.

**What made a 3D city take land on exactly 300 s.** The dash speed is not a constant: every frame the demo divides the
months left by the seconds left (minus 3.2 s for each Clarion still to come), so the finale arrives at 282 s whatever the
frame rate or the event count. A fixed 1000x would have finished early on a fast machine and late on a slow one.

**Sound.** The page is muted (?probe=1) and the music bar is LOCKED (`jtGame.music.locked`) so the recorder chooses the
seven cues itself and the bar always names the track the video plays; the cue sheet is written beside the MP4s
(`*_soundtrack.txt`). The take seed picks the cues and avoids the previous take's tracks.

**Capture.** WebGL through rafPump + captureJpeg runs ~8.5 fps on this machine (9,000 frames in ~18 min) with
preserveDrawingBuffer on for probes. The heavy part is the decade dash (thousands of construction completions; chunk
rebuilds are not time-budgeted under rafPump because virtual time does not advance inside a frame — fine for capture).

**Gates.** DRY=1 (the demo at scale 0.1, ~1,000 frames) is the battery's ninth check: demoDone, the century ended, >= 15
Clarions, >= 2 talks, the Hall signed, >= 11 decades seen in play, no page errors, frameErrs 0.

**Result.** PACK PASS: 16:9 39 MB + 4:3 38.97 MB (300 s each), 45 store images; 9,000 frames in 1,461 s (~6-8.5 fps capture); the century 1910 -> 2020 with all 16 Clarions and the Hall signed. Chapters: title 0:00, deck to 0:30, office 0:30, map 0:49, Treasury 1:02, build-up 1:08, the club 1:24, the dash 1:38, the Hall 4:49.

**Contact-sheet findings.** Night and dusk dominate the dash frames (the visual clock runs its own day/night beyond 16x) — good for neon, but schedule one noon beat for the store art. The tower top-out toast stacked during the dash (it read the menu speed, not the demo override) — fix in v3.01.

**For the next take.** A rain night and the river traffic (v3.01 roadmap) would give the dash more variety; consider a
first-person stroll beat at night between the club and the dash.

## v3.01 take 1 (2026-12-02, Claude)

**What changed in the pilot.** The build-up beat now shows the Total War camera: the map tilts from v3.00's framing
(MAP_PITCH0) down toward 0.6 rad while it turns, so the rising skyline is seen against the horizon instead of from
above. The title cue is the 2025 bed under its true name, "The Unlikeliness Sets The Boundary (Alpha Remaster)"
(0741A); the cue sheet names it so.

**Result.** PACK PASS: 16:9 39 MB + 4:3 38.96 MB (300 s each), 45 store images; 9,000 frames in 1,498 s under one gentle
envelope (peak 1.73 GB, never under 12.3 GB free); the century 1910 -> 2020, 12 decades, 16 Clarions, the Hall signed
(7 Keys this take: the seed's city earned one fewer than take 1's 8; the gate asks for none).

**Contact-sheet findings.** More daylight than v3.00 (the noon note above helped by chance: the dash's visual clock
landed on day more often); the tilted build-up frame reads as a real skyline shot; the music bar on the title frames
credits the bed's catalog title. No stacked tower toasts on any dash frame of the contact sheet (the v3.01 speed guard; v3.00's sheet showed them).

**For the next take.** Script a right-button slide across the river in the map beat (the new pan), and a Songbook page
beat with the ♪ following a shuffle, so the video shows the v3.01 controls being used, not only their result.
