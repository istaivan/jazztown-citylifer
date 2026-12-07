// voices.js — JazzTown CityLifer v3.00. What the citizens say when the mayor stops them on the street (E).
// v1.97 talked through Rosebud's LLM bridge (ChatManager.js posted to window.parent — it cannot work offline or in an
// EXE). v3.00 keeps the conversation: every line reacts to the decade, the tax rate, the services, jazz culture, crime,
// unemployment, the nearest club and the latest headline, so the street is the mayor's real-time opinion poll.
import { rngFrom } from './sim.js';

const ERA_LINES = {
    1910: ['The new streetcar is a marvel. Eleven minutes from the levee to City Hall!', 'Mind the horse apples, Mayor. The motorcars are worse.', 'My grandmother says gas lamps will never catch on. She says that about everything.', 'A fellow played the cornet on the riverboat last night. Never heard anything like it.'],
    1920: ['Twenty-three skidoo, Mayor!', "I don't know any speakeasy. The password is not 'swordfish'.", 'The Charleston is ruining my knees and I have never been happier.', 'They say the bands on Levee Street go till dawn. I would not know. *yawns*'],
    1930: ['Brother, can you spare a dime? ...No? A nickel, then. For the jukebox.', 'Swing is here to stay. Mark my words.', 'The WPA paved my street. First thing this city ever gave me.', 'Times are hard but the ballroom is full every Saturday.'],
    1940: ['My boy writes home about the bands in Paris. Says ours are better.', 'Victory garden on the roof, Mayor. Tomatoes the size of your fist.', "Did you catch the late set? Somebody is playing bebop and the old-timers can't stand it.", 'Rationing gas, rationing sugar — just do not ration the music.'],
    1950: ['Cool jazz on the radio, a Chevy in the driveway. What more could a person want?', 'The freeway people came round with maps. They drew a line right through the clubs.', 'Daddy-o, this town is the most.', 'My television gets three channels. Two of them are the weather.'],
    1960: ['They tore down the block I grew up on. Put up a box with windows.', 'Free jazz? I paid two dollars at the door.', 'Everybody is moving to the suburbs. More room for us.', 'Groovy town, Mayor. Mostly.'],
    1970: ['The lofts are full of fusion bands. My ceiling shakes.', 'Is the city broke? The newspaper says the city is broke.', 'Can you dig it? I can dig it.', 'My platform shoes and I are going dancing.'],
    1980: ['Glass towers everywhere. You can see your reflection from three blocks away.', 'The old club is fighting for its lease. Save the Blue Note, Mayor!', 'Totally tubular skyline you have got going.', 'My shoulder pads are load-bearing.'],
    1990: ['The streetcar is back! My grandmother says she told us so.', 'They restored the old district. It looks like the postcards.', 'All that and a bag of chips, Mayor.', 'The jazz brunch is the best thing that ever happened to Sunday.'],
    2000: ['The jazz festival brought a million people. Every one of them stood in front of me.', 'They want to put condos over the old clubs. Over my dead saxophone.', 'My phone plays jazz now. Thousands of songs, in my pocket.', 'Y2K came and went and the city still swings.'],
    2010: ['Green roofs, late sets, bike lanes. Not bad, Mayor.', 'The jazz quarter is protected now. Took a hundred years.', 'I posted the bandstand on my feed. Four likes. All my aunt.', 'Street musicians on every corner. The good kind.'],
    2020: ['A hundred and ten years of JazzTown. Still swinging.', 'The trams drive themselves now. The bell still rings, though.', 'My grandfather played the Savoy. I play it too.', 'History is going to be kind to you, Mayor. Probably.'],
};
const MOOD = {
    taxHigh: ['Taxes this high? I am thinking of moving to the county.', 'Every time you raise the taxes, an angel loses its trombone.', 'At this rate I will be paying taxes on my taxes.'],
    taxLow: ['Taxes so low I bought a second hat.', 'Low taxes, Mayor! I salute you with my second hat.'],
    crime: ['Somebody pinched my pocketbook outside the club. Where are the police?', 'Bad sorts on my corner after dark. More beat cops, Mayor.'],
    police: ['Never felt safer walking home from a late set.'],
    unemployed: ['Been looking for work three months. Zone some shops or something!', 'No jobs on my side of town, Mayor. Factories, offices — anything.'],
    noJazz: ['This town used to swing. Now it just... sways.', 'We need more clubs, Mayor. A city without jazz is just buildings.'],
    jazzHigh: ['Best music in the world, right here. Folks come from Paris to hear our bands.', 'Jazz culture is through the roof. My cat can scat.'],
    happyHigh: ['I love this town. I tell everyone. They are tired of hearing it.', 'You are doing a fine job, Mayor. Do not let it go to your head.'],
    happyLow: ['Nothing works in this city. The lamps, the trains, the Mayor...', 'I have had happier days. Most of them before you took office.'],
    broke: ['I hear the city account is in the red. Should I hold on to my wallet?'],
    rich: ['City is flush, I hear. Maybe fund the culture budget? Just a thought.'],
    prohibition: ['Lemonade? Sure. Lemonade. *winks*', 'The clubs are dry. Bone dry. Absolutely nothing going on in the back room.'],
    construction: ['All this construction. My whole block smells like wet cement.', 'Another crane! The skyline is growing like a weed.'],
};
const CLUB_LINES = ['Catch the late set at {club}. The drummer is a menace, in a good way.', 'I would give my left shoe for a table at {club} tonight.', 'The house band at {club} plays till the milkman comes.', '{club}? Best room in town. Tell them I sent you. They will not know me.'];
const GREET = { morning: ['Good morning, Mayor!', 'Mornin\'!'], day: ['Afternoon, Mayor.', 'Well, if it is not the Mayor!'], evening: ['Evening, Mayor. Going out tonight?', 'Nice night for it, Mayor.'], night: ['Bit late for a stroll, Mayor.', 'You keep musician hours, Mayor.'] };

export function voiceLine(sim, seed, ctx = {}) {
    const R = rngFrom(seed ^ Math.floor(sim.month * 7)), pick = (a) => a[Math.floor(R() * a.length) % a.length];
    const h = sim.hour, greet = pick(h < 11 ? GREET.morning : h < 17 ? GREET.day : h < 22 ? GREET.evening : GREET.night);
    const pool = [];
    const era = sim.era.decade; pool.push(...(ERA_LINES[era] || ERA_LINES[1910]).map((l) => [l, 2]));
    if (sim.tax > 0.12) pool.push(...MOOD.taxHigh.map((l) => [l, 4])); if (sim.tax < 0.06) pool.push(...MOOD.taxLow.map((l) => [l, 3]));
    if (sim.crime > 40) pool.push(...MOOD.crime.map((l) => [l, 3])); if (sim.services.police > 1.2) pool.push(...MOOD.police.map((l) => [l, 2]));
    if (sim.unemployment > 0.18) pool.push(...MOOD.unemployed.map((l) => [l, 4]));
    if (sim.jazz < 25) pool.push(...MOOD.noJazz.map((l) => [l, 3])); if (sim.jazz > 70) pool.push(...MOOD.jazzHigh.map((l) => [l, 2]));
    if (sim.happiness > 72) pool.push(...MOOD.happyHigh.map((l) => [l, 2])); if (sim.happiness < 40) pool.push(...MOOD.happyLow.map((l) => [l, 3]));
    if (sim.money < 0) pool.push(...MOOD.broke.map((l) => [l, 3])); if (sim.money > 5e6) pool.push(...MOOD.rich.map((l) => [l, 1]));
    if (sim.prohibition) pool.push(...MOOD.prohibition.map((l) => [l, 3]));
    if (ctx.construction) pool.push(...MOOD.construction.map((l) => [l, 2]));
    if (ctx.club) pool.push(...CLUB_LINES.map((l) => [l.replace('{club}', ctx.club), 3]));
    const latest = sim.news[sim.news.length - 1];
    if (latest && sim.year - latest.year <= 2) pool.push([`Did you read the paper? "${latest.title}." What a time to be alive.`, 2]);
    let total = 0; for (const [, w] of pool) total += w; let r = R() * total, line = pool[0][0];
    for (const [l, w] of pool) { r -= w; if (r <= 0) { line = l; break; } }
    return `${greet} ${line}`;
}
