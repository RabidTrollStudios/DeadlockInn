// Guests: parties arrive, queue at the front desk, check in, and then live their stay. Needs run
// down, guests choose what to do about it, and when the room runs out of towels or snacks they
// ring for more, which puts a job on the board for the robots. Guests remember what happened
// (including any robot drama they saw) and write it all into a review on the way out.
// Guests never queue with the robots: they have their own lift and never use the service corridor.

import { CLEANING, clockOf, JOBS, LIFT_TICKS, LIFT_X, PLACES } from './hotel';
import { dueNow } from './bookings';
import { eventAt, eventBonus } from './events';
import { ACTIVITIES, arrivalNeeds, grievanceFor, liveTick, moodOf, rankActivities, sleepyHour, type Activity } from './life';
import { quirkTick, raidNextDoor } from './quirks';
import { befriend, COMPLAIN_MOOD, COMPLAIN_WAIT, COMPLAINT_LINES, DESK_REPLIES, friendLine, friendToVisit, visitSpot, waveAtFans, wantsToVisit } from './social';
import { cakeTime, choosePurpose, mergeBonus, PURPOSES, updateWeather, WEATHER_FANS, WEATHER_MOOD, type Weather } from './trips';
import { writeReview } from './reviews';
import { roll as rollStream } from './rng';
import { FIRST_NAMES, HOBBIES, HOMETOWNS, KID_NAMES, SPECIES, SPECIES_IDS, TRAIT_IDS, type Need } from './species';
import type { DiaryKind, Guest, Job, JobKind, Party, Robot, World } from './types';

const roll = (w: World, n: number) => rollStream(w, 'guestRng', n);
const pick = <T>(w: World, list: T[]): T => list[roll(w, list.length)];

/** The front desk's queue runs from the desk toward the front door. */
const QUEUE_FROM = PLACES.desk + 1;
const QUEUE_TO = PLACES.door - 1;
/** A request is grumbled about after this long, and again every so often. */
const GRUMBLE_AFTER = 60;
const GRUMBLE_EVERY = 120;
/** How close a guest must be to see robot trouble. */
const SIGHT = 8;

export function memberIndex(w: World, g: Guest): number {
  return w.parties[g.party].members.indexOf(g.id);
}

export function leaderOf(w: World, party: Party): Guest {
  return w.guests[party.members[0]];
}

function makeGuest(w: World, party: Party, species: string, name: string, kid: boolean, settled: boolean): Guest {
  const room = w.rooms[party.room];
  const g: Guest = {
    id: w.guests.length,
    name,
    species,
    trait: pick(w, TRAIT_IDS),
    party: party.id,
    kid,
    floor: settled ? room.floor : 0,
    x: settled ? room.x0 + party.members.length : PLACES.door,
    dir: -1,
    state: settled ? 'inRoom' : 'arriving',
    activity: settled ? 'tv' : 'walk',
    until: 0,
    busy: false,
    lift: 0,
    pace: 0,
    needs: settled
      ? { hunger: 400 + roll(w, 600), energy: 400 + roll(w, 600), hygiene: 400 + roll(w, 600), fun: 400 + roll(w, 600), social: 400 + roll(w, 600) }
      : arrivalNeeds((n) => roll(w, n)),
    mood: 60,
    moodSum: 0,
    moodTicks: 0,
    boost: 0,
    meal: false,
    say: null,
    diary: [],
    seen: [],
    fan: null,
    friends: [],
    visiting: null,
    needsLog: [],
    history: [],
    hometown: pick(w, HOMETOWNS[species] ?? ['Somewhere Nice']),
    hobby: pick(w, HOBBIES),
    lost: false,
    searching: null,
  };
  w.guests.push(g);
  party.members.push(g.id);
  return g;
}

/** Books a party into a room: one guest (45%), a couple (30%) or a family with children. */
export function bookParty(w: World, roomIndex: number, settled: boolean, group: string | null = null): Party {
  const r = roll(w, 100);
  const size = r < 45 ? 1 : r < 75 ? 2 : r < 90 ? 3 : 4;
  const room = w.rooms[roomIndex];
  const purpose = choosePurpose(w, size);
  const party: Party = {
    id: w.parties.length,
    room: roomIndex,
    members: [],
    arrived: w.tick,
    checkout: w.tick + purpose.stay[0] + roll(w, purpose.stay[1]),
    bags: settled,
    unpacked: settled,
    checkedIn: settled ? w.tick : -1,
    purpose: purpose.id,
    cakeAt: -1,
    cakeJob: null,
    complained: false,
    walkedOut: false,
    group,
    special: null,
  };
  if (purpose.id === 'birthday') party.cakeAt = cakeTime(w, party);
  w.parties.push(party);
  const species = pick(w, SPECIES_IDS);
  const sp = SPECIES[species];
  const surname = pick(w, sp.surnames);
  makeGuest(w, party, species, `${pick(w, FIRST_NAMES)} ${surname}`, false, settled);
  const withKids = size > 2 || (size === 2 && roll(w, 100) < sp.kids / 3);
  for (let i = 1; i < size; i++) {
    const kid = withKids && (i >= 2 || size === 2);
    if (kid) makeGuest(w, party, species, `${pick(w, KID_NAMES)} ${surname}`, true, settled);
    else {
      // Partners are sometimes another species entirely. The inn doesn't judge.
      const other = roll(w, 100) < 30 ? pick(w, SPECIES_IDS) : species;
      makeGuest(w, party, other, `${pick(w, FIRST_NAMES)} ${other === species ? surname : pick(w, SPECIES[other].surnames)}`, false, settled);
    }
  }
  room.party = party.id;
  room.state = 'occupied';
  room.towels = w.scenario.stock.towels;
  room.minibar = w.scenario.stock.minibar;
  if (!settled) say(w, leaderOf(w, party), group ? `We're with ${group}!` : sp.hello, 30);
  if (group) remember(w, leaderOf(w, party), 'treat', `Came on the bus with ${group}. Very loud bus.`, 2);
  return party;
}

export function say(w: World, g: Guest, text: string, ticks = 25) {
  g.say = { text, until: w.tick + ticks };
}

export function remember(w: World, g: Guest, kind: DiaryKind, text: string, weight: number) {
  g.diary.push({ tick: w.tick, kind, text, weight });
}

/** Remembers something once per key. Returns false if it was already remembered. */
function noticeOnce(g: Guest, key: string): boolean {
  if (g.seen.includes(key)) return false;
  g.seen.push(key);
  return true;
}

export function postJob(w: World, kind: JobKind, room: number, guest: number | null, delay = 0): Job | null {
  if (!w.scenario.jobs.includes(kind)) return null;
  const job: Job = { id: w.jobs.length, kind, room, guest, posted: w.tick + delay, claimedBy: null, claims: 0, done: false, doneTick: -1, doneBy: [] };
  w.jobs.push(job);
  return job;
}

/** Jobs a party asked for: their bags, towels, meals. */
export function partyJobs(w: World, party: Party): Job[] {
  return w.jobs.filter((j) => j.room === party.room && j.guest !== null && w.guests[j.guest].party === party.id);
}

function pending(w: World, party: Party, kind: JobKind): Job | undefined {
  return partyJobs(w, party).find((j) => j.kind === kind && !j.done);
}

const REQUEST_LINE: Partial<Record<JobKind, string>> = {
  towels: 'Could we get some fresh towels?',
  roomService: 'Room service, please!',
};

/** Rings for something, unless it's already on its way. Without robots for it, the day shift restocks. */
function request(w: World, g: Guest, kind: 'towels' | 'roomService') {
  const party = w.parties[g.party];
  const room = w.rooms[party.room];
  if (pending(w, party, kind)) return;
  if (!w.scenario.jobs.includes(kind)) {
    if (kind === 'towels') room.towels = Math.max(1, w.scenario.stock.towels);
    else room.minibar = Math.max(1, w.scenario.stock.minibar);
    return;
  }
  postJob(w, kind, party.room, g.id);
  say(w, g, REQUEST_LINE[kind]!);
}

/** Called by DoJob. A job that was already done is a double delivery. */
export function finishJob(w: World, job: Job, r: Robot) {
  job.doneBy.push(r.id);
  const asker = job.guest !== null ? w.guests[job.guest] : null;
  if (job.done) {
    const first = w.robots[job.doneBy[0]];
    w.incidents.push({
      tick: w.tick,
      kind: 'double',
      robots: [first.id, r.id],
      things: [],
      text: `${first.name} and ${r.name} both took job #${job.id} (${JOBS[job.kind].label}, room ${w.rooms[job.room].number}) and both did it.`,
    });
    r.say = { text: 'Hey! That was MY job!', until: w.tick + 25 };
    if (asker && asker.state !== 'gone') {
      remember(w, asker, 'double', `${first.name} and ${r.name} both brought the ${JOBS[job.kind].label.toLowerCase()}, then argued about who brought it first.`, 8);
      say(w, asker, 'Two of you?!');
      asker.boost = Math.min(30, asker.boost + 10);
      if (job.kind === 'towels') w.rooms[job.room].towels += 2;
    }
    return;
  }
  job.done = true;
  job.doneTick = w.tick;
  const room = w.rooms[job.room];
  if (CLEANING.includes(job.kind) && room.state === 'dirty') {
    const left = w.jobs.some((j) => j.room === job.room && CLEANING.includes(j.kind) && !j.done && j.posted >= room.dirtySince);
    if (!left) room.state = 'ready';
  }
  if (!asker) return;
  const party = w.parties[asker.party];
  const waited = w.tick - job.posted;
  if (job.kind === 'luggage') party.bags = true;
  if (job.kind === 'towels') room.towels += Math.max(2, w.scenario.stock.towels);
  if (job.kind === 'roomService') asker.meal = true;
  if (asker.state === 'gone') return;
  if (asker.busy && asker.activity === 'sleep') {
    // A delivery at the door wakes whoever asked. Not everyone takes it well.
    asker.busy = false;
    asker.needs.energy = Math.max(0, asker.needs.energy - 60);
    remember(w, asker, 'restless', `${r.name} knocked with the ${JOBS[job.kind].label.toLowerCase()} while I was fast asleep.`, 4);
    say(w, asker, '*yawn* ...thanks?');
  }
  if (party.cakeJob === job.id) {
    remember(w, asker, 'birthday', `${r.name} brought the birthday cake! Everyone sang. The robots beeped along.`, waited <= 60 ? 7 : 4);
    say(w, asker, 'Happy birthday to us!');
    for (const id of party.members) w.guests[id].boost = Math.min(30, w.guests[id].boost + 20);
    return;
  }
  const sp = SPECIES[asker.species];
  const what = job.kind === 'luggage' ? 'our bags' : `the ${JOBS[job.kind].label.toLowerCase()}`;
  if (waited <= 40) {
    remember(w, asker, 'served', `${r.name} brought ${what} in ${waited} minutes, and waved.`, 2);
    asker.fan ??= r.id;
    if (r.notes.length < 12 && roll(w, 100) < 30) r.notes.push(`"Thank you for ${what}!" - ${asker.name}, room ${room.number}`);
    const kid = party.members.map((id) => w.guests[id]).find((m) => m.kid && m.state !== 'gone');
    if (kid && r.notes.length < 12 && roll(w, 100) < 40) r.notes.push(`A crayon drawing of ${r.name} with a big smile, by ${kid.name}`);
    say(w, asker, sp.cheer);
  } else {
    remember(w, asker, 'waited', `Waited ${waited} minutes for ${what}.`, waited > 150 ? 6 : 3);
    say(w, asker, 'Finally!');
  }
}

/** Takes one step toward `x` on this floor, at the guest's own pace. True when there. */
function walkToward(g: Guest, x: number): boolean {
  if (g.x === x) return true;
  // Tired guests drag their feet.
  const stride = SPECIES[g.species].stride + (g.needs.energy < 200 ? 1 : 0);
  if (++g.pace < stride) return false;
  g.pace = 0;
  g.dir = Math.sign(x - g.x);
  g.x += g.dir;
  return g.x === x;
}

/** The guest lift fits four. Anyone else waits by the doors. */
export const LIFT_SEATS = 4;

const SOUVENIRS = ['a tiny robot keychain', 'a snow globe of the inn', 'a "I survived the elevator" mug', 'a postcard of the service corridor', 'a plush bellhop robot'];

function liftRiders(w: World): number {
  return w.guests.filter((o) => o.state !== 'gone' && o.x === LIFT_X && o.lift > 0).length;
}

/** Walks toward a spot, taking the guest lift between floors. True on arrival. */
function travel(w: World, g: Guest, floor: number, x: number): boolean {
  if (g.floor !== floor) {
    if (g.x !== LIFT_X) {
      walkToward(g, LIFT_X);
      return false;
    }
    if (g.lift === 0 && liftRiders(w) >= LIFT_SEATS) return false;
    if (++g.lift >= LIFT_TICKS) {
      g.floor += Math.sign(floor - g.floor);
      g.lift = 0;
    }
    return false;
  }
  return walkToward(g, x);
}

/** Where a guest stands for an activity. */
function spotFor(w: World, g: Guest, a: Activity): { floor: number; x: number } {
  if (a.place === 'lobby') return { floor: 0, x: a.spot };
  if (a.id === 'visit' && g.visiting !== null && w.guests[g.visiting].state === 'inRoom') return visitSpot(w, w.guests[g.visiting]);
  const room = w.rooms[w.parties[g.party].room];
  return { floor: room.floor, x: room.x0 + a.spot };
}

/** Chooses what to do next. Running out of something is the moment a guest rings for help. */
function decide(w: World, g: Guest) {
  const party = w.parties[g.party];
  const room = w.rooms[party.room];
  const sp = SPECIES[g.species];
  const { hour } = clockOf(w.tick);
  let next: Activity | null = null;
  const late = partyJobs(w, party).find((j) => !j.done && w.tick - j.posted > COMPLAIN_WAIT);
  const friend = friendToVisit(w, g);
  if (late && !g.kid && !party.complained && g.mood < COMPLAIN_MOOD) {
    next = ACTIVITIES.complain;
    party.complained = true;
    const what = late.kind === 'luggage' ? 'our bags' : `the ${JOBS[late.kind].label.toLowerCase()}`;
    const since = clockOf(late.posted);
    say(w, g, pick(w, COMPLAINT_LINES).replace('{what}', what).replace('{time}', `${since.hour}:${String(since.minute).padStart(2, '0')}`), 40);
  } else if (g.meal) {
    g.meal = false;
    next = ACTIVITIES.eat;
    remember(w, g, 'meal', `Room service brought ${sp.dish}.`, 2);
  } else if (party.bags && !party.unpacked && g.id === party.members[0]) {
    next = ACTIVITIES.unpack;
  } else if ((sleepyHour(sp, hour) || (g.kid && (hour >= 20 || hour < 7))) && g.needs.energy < 950) {
    next = ACTIVITIES.sleep;
  } else if (g.kid && hour === 13 && g.needs.energy < 800) {
    next = ACTIVITIES.nap;
  } else if (friend && wantsToVisit(w, g)) {
    next = ACTIVITIES.visit;
    g.visiting = friend.id;
  } else {
    const bonus = mergeBonus(eventBonus(w.tick), PURPOSES[party.purpose].likes, WEATHER_MOOD[w.weather as Weather]);
    const company = party.members.some((id) => id !== g.id && w.guests[id].state === 'inRoom');
    const playmate = g.kid ? kidToPlayWith(w, g) : null;
    if (playmate && roll(w, 100) < 50) {
      next = ACTIVITIES.tag;
      if (noticeOnce(g, `tag:${playmate.id}`)) remember(w, g, 'treat', `Played tag in the hallway with ${playmate.name}.`, 2);
    }
    for (const { activity } of next ? [] : rankActivities({ ...g, company }, hour, (n) => roll(w, n), bonus)) {
      if (activity.uses === 'towels' && room.towels === 0) {
        request(w, g, 'towels');
        continue;
      }
      if (activity.uses === 'minibar' && room.minibar === 0 && !raidNextDoor(w, g)) {
        request(w, g, 'roomService');
        continue;
      }
      if (activity.place === 'lobby' && g.kid) continue;
      next = activity;
      break;
    }
  }
  // Waiting on something with nothing better to do: pace and grumble.
  const waiting = partyJobs(w, party).some((j) => !j.done && w.tick - j.posted > GRUMBLE_AFTER);
  if (waiting && g.mood < 40 && !g.kid && roll(w, 100) < 40) next = ACTIVITIES.pace;
  next ??= ACTIVITIES.gaze;
  g.activity = next.id;
  g.busy = false;
  g.until = 0;
  g.state = next.place === 'lobby' ? 'outing' : 'inRoom';
  if (next.place === 'lobby' && !g.kid) bringKids(w, g, next);
}

/** Kids can't go down to the lobby alone, but they love tagging along with a grown-up. */
function bringKids(w: World, g: Guest, a: Activity) {
  for (const id of w.parties[g.party].members) {
    const kid = w.guests[id];
    if (!kid.kid || kid.state !== 'inRoom' || kid.activity === 'sleep' || roll(w, 100) >= 60) continue;
    kid.activity = a.id;
    kid.busy = false;
    kid.until = 0;
    kid.state = 'outing';
  }
}

function begin(w: World, g: Guest) {
  const a = ACTIVITIES[g.activity];
  g.history.push({ tick: w.tick, activity: a.id });
  if (g.history.length > 30) g.history.shift();
  if (a.id === 'shop' && noticeOnce(g, 'souvenir')) remember(w, g, 'treat', `Bought ${pick(w, SOUVENIRS)} at the gift shop.`, 2);
  const room = w.rooms[w.parties[g.party].room];
  if (a.uses === 'towels') room.towels = Math.max(0, room.towels - 1);
  if (a.uses === 'minibar') room.minibar = Math.max(0, room.minibar - 1);
  g.busy = true;
  g.until = w.tick + a.ticks[0] + (a.ticks[1] > 0 ? roll(w, a.ticks[1]) : 0);
  if (a.id === 'visit' && g.visiting !== null) {
    const f = w.guests[g.visiting];
    const room = w.rooms[w.parties[f.party].room];
    remember(w, g, 'visit', `Dropped in on ${f.name} in room ${room.number}.`, 2);
    remember(w, f, 'visit', `${g.name} dropped by for a chat.`, 1);
    f.needs.social = Math.min(1000, f.needs.social + 120);
    say(w, f, 'Come in, come in!');
  }
  const event = eventAt(w.tick);
  if (event && event.bonus[a.id] && noticeOnce(g, `event:${event.id}:${Math.floor(w.tick / 1440)}`)) remember(w, g, 'treat', event.memory, 2);
}

function finish(w: World, g: Guest) {
  const party = w.parties[g.party];
  if (g.activity === 'unpack') {
    party.unpacked = true;
    remember(w, g, 'unpack', 'Unpacked and found a towel folded into a swan.', 1);
  }
  if (g.activity === 'complain') {
    remember(w, g, 'complaint', `Went down to the front desk to complain. ${pick(w, DESK_REPLIES)}`, 5);
    g.boost = Math.min(30, g.boost + 10);
  }
  if (g.activity === 'visit') g.visiting = null;
  g.busy = false;
}

/** Grievance from everything the party is still waiting for. */
function grievance(w: World, party: Party): number {
  let total = 0;
  for (const j of partyJobs(w, party)) if (!j.done && j.posted <= w.tick) total += grievanceFor(w.tick - j.posted);
  return Math.floor((total * PURPOSES[party.purpose].patience) / 100);
}

const GRUMBLES: Partial<Record<JobKind, string[]>> = {
  luggage: ['Where are our bags?', 'My toothbrush is in that suitcase!'],
  towels: ['Still no towels...', 'I am drip-drying here!'],
  roomService: ['My tummy is rumbling!', 'Is the food walking here by itself?'],
};

function grumbleAboutWaits(w: World, party: Party) {
  for (const j of partyJobs(w, party)) {
    if (j.done || j.guest === null) continue;
    const waited = w.tick - j.posted;
    if (waited < GRUMBLE_AFTER || (waited - GRUMBLE_AFTER) % GRUMBLE_EVERY !== 0) continue;
    const g = w.guests[j.guest];
    if (g.state !== 'gone') say(w, g, waited > 200 ? SPECIES[g.species].grumble : pick(w, GRUMBLES[j.kind] ?? ['Hello?']));
  }
}

function updateLeaderArrival(w: World, g: Guest, party: Party) {
  if (g.state === 'arriving') {
    if (!w.deskQueue.includes(party.id)) w.deskQueue.push(party.id);
    g.state = 'queue';
  }
  if (g.state === 'queue' && walksOut(w, g, party)) return;
  if (g.state === 'queue') {
    const slot = w.deskQueue.indexOf(party.id);
    walkToward(g, Math.min(QUEUE_TO, QUEUE_FROM + slot));
    if (slot === 0 && g.x === QUEUE_FROM && w.tick >= w.deskBusyUntil) {
      g.state = 'checkin';
      w.deskBusyUntil = w.tick + 3 + party.members.length * 2;
    }
    return;
  }
  if (g.state === 'checkin' && w.tick >= w.deskBusyUntil) {
    w.deskQueue.shift();
    party.checkedIn = w.tick;
    const waited = w.tick - party.arrived;
    if (waited > 25) remember(w, g, 'queue', `Queued ${waited} minutes at the front desk.`, 2);
    deskSwap(w, g, party);
    deskGossip(w, g);
    remember(w, g, 'checkin', `Checked into room ${w.rooms[party.room].number}.`, 0);
    specialRequest(w, g, party);
    floorFeelings(w, g, party);
    postJob(w, 'luggage', party.room, g.id);
    for (const id of party.members) w.guests[id].state = 'toRoom';
  }
}

/** Things guests say to nobody in particular while they're busy. */
const CHATTER: Record<string, string[]> = {
  tv: ['This show is SO good.', 'No! Not the cliffhanger!', 'Who keeps changing the channel?'],
  bath: ['Rubber duck, my old friend.', 'Bubbles! More bubbles!', 'I could stay in here forever.'],
  read: ['Just one more chapter.', 'The butler did it. I knew it.'],
  snack: ['Minibar prices are a crime.', 'Mmm, tiny pretzels.'],
  eat: ['Compliments to the robot chef!', 'This is excellent.'],
  gaze: ['What a view.', 'Is that robot... stuck?'],
  yoga: ['Breathe in... breathe out...', 'My spine is a pretzel.'],
  guitar: ['A song about elevators!', 'Plink. Plonk. Perfect.'],
  phone: ['Yes, Mum, I am eating properly.', 'The robots are so cute here!'],
  cafe: ['Best cocoa in town.', 'Extra marshmallows, please.'],
  piano: ['This one is called "Waiting for the Elevator".', 'La la la!'],
  dance: ['Nobody is watching. Probably.', 'Shake it!'],
};

function chatter(w: World, g: Guest, a: Activity) {
  const lines = CHATTER[a.id];
  if (lines) say(w, g, pick(w, lines), 20);
}

/** How long a party will stand in line before some give up and go elsewhere. */
export const QUEUE_PATIENCE = 90;

/** Fed up with the line, a party may walk out without checking in. True if they left. */
function walksOut(w: World, g: Guest, party: Party): boolean {
  const waited = w.tick - party.arrived;
  if (waited < QUEUE_PATIENCE || w.deskQueue.indexOf(party.id) === 0 || w.tick % 10 !== 0 || roll(w, 100) >= 25) return false;
  w.deskQueue.splice(w.deskQueue.indexOf(party.id), 1);
  remember(w, g, 'missing', `Stood in line ${waited} minutes and never reached the front desk. Went to the inn across the street.`, 9);
  say(w, g, SPECIES[g.species].grumble, 30);
  for (const id of party.members) {
    const m = w.guests[id];
    m.state = 'leaving';
    m.busy = false;
  }
  party.checkedIn = w.tick;
  party.checkout = w.tick;
  party.walkedOut = true;
  return true;
}

/** Another child on this floor, awake and in their room, who might be up for a game of tag. */
function kidToPlayWith(w: World, g: Guest): Guest | null {
  return (
    w.guests.find(
      (o) => o.kid && o.id !== g.id && o.party !== g.party && o.state === 'inRoom' && o.floor === g.floor && !(o.busy && (o.activity === 'sleep' || o.activity === 'nap')),
    ) ?? null
  );
}

/** A child playing tag runs into the guest lift and pops out on another floor. */
function wanderOff(w: World, kid: Guest) {
  const parent = w.parties[kid.party].members.map((id) => w.guests[id]).find((m) => !m.kid && m.state === 'inRoom');
  if (!parent) return;
  const floor = 1 + ((kid.floor + roll(w, 4)) % 5);
  if (floor === kid.floor) return;
  kid.lost = true;
  kid.floor = floor;
  kid.x = LIFT_X;
  kid.activity = 'gaze';
  kid.busy = true;
  kid.until = w.tick + 60;
  kid.state = 'outing';
  say(w, kid, 'Where is everybody?');
  parent.searching = kid.id;
  parent.activity = 'search';
  parent.busy = false;
  say(w, parent, `Has anyone seen ${kid.name.split(' ')[0]}?!`, 40);
}

/** A parent searching for a lost child walks to them; finding them brings everyone back. */
function search(w: World, g: Guest): boolean {
  if (g.searching === null) return false;
  const kid = w.guests[g.searching];
  if (!travel(w, g, kid.floor, kid.x)) return true;
  remember(w, g, 'treat', `Lost ${kid.name} for a bit. Found them on floor ${kid.floor} admiring the view.`, 4);
  remember(w, kid, 'treat', 'Went exploring all by myself!', 3);
  say(w, g, 'There you are!');
  kid.lost = false;
  kid.state = 'toRoom';
  kid.busy = false;
  g.searching = null;
  g.state = 'toRoom';
  return true;
}

/** Word gets around: the desk mentions any robots stuck in a standoff right now. */
function deskGossip(w: World, g: Guest) {
  for (const cycle of w.cycles) {
    if (!noticeOnce(g, `gossip:${cycle.join(',')}`)) continue;
    const names = cycle.map((id) => w.robots[id].name).join(' and ');
    const since = w.incidents.find((i) => i.kind === 'deadlock' && i.robots.join(',') === cycle.join(','));
    const when = since ? ` since ${clockOf(since.tick).hour}:${String(clockOf(since.tick).minute).padStart(2, '0')}` : '';
    remember(w, g, 'witness', `The desk robot whispered that ${names} have been in a standoff${when}. Nobody knows who should move first.`, 5);
  }
}

/** Guests who arrive in the rain are soggy and want a bath first. */
function soak(w: World, g: Guest) {
  g.needs.hygiene = Math.max(0, g.needs.hygiene - 300);
  g.needs.fun = Math.max(0, g.needs.fun - 100);
  if (noticeOnce(g, 'soaked')) remember(w, g, 'waited', 'Arrived soaked to the bone. Squelched all the way to the desk.', 2);
}

/** At the desk, a party that cares about height gets a better room if one is free. */
function deskSwap(w: World, g: Guest, party: Party) {
  const pref = SPECIES[g.species].floors;
  if (pref === 'any') return;
  const good = (floor: number) => (pref === 'high' ? floor >= 4 : floor <= 2);
  const now = w.rooms[party.room];
  if (good(now.floor)) return;
  const better = w.rooms.find((r) => r.state === 'ready' && good(r.floor));
  if (!better) return;
  now.party = null;
  now.state = 'ready';
  better.party = party.id;
  better.state = 'occupied';
  better.towels = now.towels;
  better.minibar = now.minibar;
  party.room = better.index;
  party.special = pref === 'high' ? 'a room up high' : 'a room near the ground';
}

/** Some parties ask for a little extra at the desk. */
function specialRequest(w: World, g: Guest, party: Party) {
  if (party.special || roll(w, 100) >= 20) return;
  party.special = 'a late checkout';
  party.checkout += 60;
  remember(w, g, 'treat', 'Asked for a late checkout. The desk robot said "of course!" in three languages.', 1);
}

/** Some species care which floor they're on: owls and cats like it high, bears and sloths low. */
function floorFeelings(w: World, g: Guest, party: Party) {
  const floor = w.rooms[party.room].floor;
  const pref = SPECIES[g.species].floors;
  if (pref === 'high' && floor <= 2) remember(w, g, 'waited', `Room ${w.rooms[party.room].number}? So close to the ground. No view at all.`, 3);
  else if (pref === 'low' && floor >= 4) remember(w, g, 'waited', `Room ${w.rooms[party.room].number}? Way up there? I don't do heights.`, 3);
  else if (pref !== 'any') {
    remember(w, g, 'treat', `Room ${w.rooms[party.room].number} was on just the right floor.`, 1);
    g.boost = Math.min(30, g.boost + 6);
    return;
  }
  if (pref !== 'any') g.boost = Math.max(-15, g.boost - 8);
}

/** Companions stand behind their leader until the party has checked in. */
function tagAlong(w: World, g: Guest, party: Party) {
  const lead = leaderOf(w, party);
  g.state = lead.state === 'checkin' ? 'checkin' : 'queue';
  walkToward(g, Math.min(PLACES.door, lead.x + memberIndex(w, g)));
}

function updateGuest(w: World, g: Guest) {
  const party = w.parties[g.party];
  const lead = leaderOf(w, party);
  if (party.checkedIn < 0) {
    if (g === lead) updateLeaderArrival(w, g, party);
    else tagAlong(w, g, party);
    liveTick(g.needs, g.species, null, w.tick, g.trait);
    return;
  }
  if (g.state === 'leaving') {
    if (travel(w, g, 0, PLACES.door)) {
      g.state = 'gone';
      if (party.members.every((id) => w.guests[id].state === 'gone')) checkOut(w, party);
    }
    liveTick(g.needs, g.species, null, w.tick, g.trait);
    return;
  }
  // Packing starts half an hour before checkout.
  if (g === lead && w.tick === party.checkout - 30 && g.state === 'inRoom' && !(g.busy && g.activity === 'sleep')) {
    g.activity = 'pack';
    g.busy = false;
    say(w, g, 'Time to pack!');
  }
  // The leader calls checkout time, once awake.
  if (g === lead && w.tick >= party.checkout && !(lead.activity === 'sleep' && lead.busy)) {
    for (const id of party.members) {
      const m = w.guests[id];
      m.state = 'leaving';
      m.busy = false;
      m.activity = 'walk';
    }
    say(w, g, 'Time to check out!');
    return;
  }
  if (g.state === 'toRoom') {
    const room = w.rooms[party.room];
    if (travel(w, g, room.floor, room.x0 + 1 + memberIndex(w, g))) decide(w, g);
    liveTick(g.needs, g.species, null, w.tick, g.trait);
    return;
  }
  if (search(w, g)) {
    liveTick(g.needs, g.species, null, w.tick, g.trait);
    return;
  }
  // In the room or out on the lobby floor.
  const a = ACTIVITIES[g.activity] ?? ACTIVITIES.gaze;
  if (!g.busy) {
    const spot = spotFor(w, g, a);
    if (travel(w, g, spot.floor, spot.x)) begin(w, g);
    liveTick(g.needs, g.species, null, w.tick, g.trait);
    return;
  }
  if (a.id === 'pace') {
    const room = w.rooms[party.room];
    walkToward(g, room.x0 + (w.tick % 8 < 4 ? 0 : 4));
  }
  if (a.id === 'tag') {
    // Tag runs the length of a room and a half each way, out into the hall.
    const room = w.rooms[party.room];
    walkToward(g, Math.max(3, Math.min(27, room.x0 + (w.tick % 14 < 7 ? -3 : 7))));
    if (!g.lost && roll(w, 1000) < 4) wanderOff(w, g);
  }
  liveTick(g.needs, g.species, a, w.tick, g.trait);
  if (!g.say && !g.kid && roll(w, 400) === 0) chatter(w, g, a);
  if (w.tick >= g.until) {
    finish(w, g);
    if (a.place === 'lobby') g.state = 'toRoom';
    else decide(w, g);
  }
}

function checkOut(w: World, party: Party) {
  const room = w.rooms[party.room];
  const lead = leaderOf(w, party);
  if (party.walkedOut) {
    // They never got as far as the room, so it is still clean.
    room.party = null;
    room.state = 'ready';
    w.reviews.push(writeReview(w, party));
    return;
  }
  for (const j of partyJobs(w, party)) {
    if (!j.done && j.id === party.cakeJob) remember(w, w.guests[j.guest!], 'missing', 'Our birthday cake never came. We sang to a bread roll.', 9);
    else if (!j.done) remember(w, w.guests[j.guest!], 'missing', `Never got ${j.kind === 'luggage' ? 'our bags' : `the ${JOBS[j.kind].label.toLowerCase()}`}.`, 7);
  }
  room.party = null;
  room.state = 'dirty';
  room.dirtySince = w.tick;
  w.reviews.push(writeReview(w, party));
  postJob(w, 'laundry', party.room, null);
  let cleaning = 0;
  for (const kind of CLEANING) if (postJob(w, kind, party.room, null, roll(w, 4))) cleaning++;
  // Floors with no cleaning robots in this level are cleaned by the off-screen day shift.
  if (cleaning === 0) room.state = 'ready';
  say(w, lead, SPECIES[lead.species].signoff, 30);
}

const WITNESS: Record<string, string[]> = {
  deadlock: [
    'Watched {robots} stand nose to nose, each waiting for the other to move. Neither did.',
    'Saw {robots} have a very polite standoff. It is still going, probably.',
  ],
  livelock: ['Watched {robots} do an "after you" dance in the corridor for ages. Very courteous. No progress.', 'Saw {robots} back up, come forward, back up, come forward. Mesmerizing.'],
  starvation: ['Felt sorry for {robots}, who waited and waited for the elevator while everyone else went first.'],
  double: ['Saw {robots} argue over a job they had both done.'],
};

/** Guests close enough to see robot trouble remember it. Drama is fun to watch. */
function witness(w: World) {
  for (const inc of w.incidents) {
    if (inc.tick !== w.tick) continue;
    const where = inc.robots.map((id) => w.robots[id]);
    const names = where.map((r) => r.name).join(' and ');
    for (const g of w.guests) {
      if (g.state === 'gone' || g.lift > 0) continue;
      if (!where.some((r) => r.floor === g.floor && !r.riding && Math.abs(r.x - g.x) <= SIGHT)) continue;
      if (!noticeOnce(g, `inc:${inc.kind}:${inc.tick}:${inc.robots.join(',')}`)) continue;
      remember(w, g, 'witness', pick(w, WITNESS[inc.kind]).replace('{robots}', names), inc.kind === 'double' ? 4 : 6);
      say(w, g, SPECIES[g.species].gasp);
      g.boost = Math.min(30, g.boost + 12);
      g.needs.fun = Math.min(1000, g.needs.fun + 80);
    }
  }
  // Robots still stuck in a standoff are noticed by anyone who walks past later.
  for (const cycle of w.cycles) {
    const stuck = cycle.map((id) => w.robots[id]);
    for (const g of w.guests) {
      if (g.state === 'gone' || g.lift > 0) continue;
      if (!stuck.some((r) => r.floor === g.floor && !r.riding && Math.abs(r.x - g.x) <= 2)) continue;
      if (!noticeOnce(g, `cycle:${cycle.join(',')}`)) continue;
      remember(w, g, 'witness', `Walked past ${stuck.map((r) => r.name).join(' and ')}, frozen in a standoff. Took a photo.`, 5);
      say(w, g, 'Are they... okay?');
    }
  }
}

/** Guests sharing the cafe at the same time get chatting. */
function mingle(w: World) {
  const there = w.guests.filter((g) => g.state === 'outing' && g.busy && g.floor === 0 && (g.activity === 'cafe' || g.activity === 'chat'));
  for (const g of there) {
    for (const o of there) {
      if (o.party === g.party || !noticeOnce(g, `chat:${o.party}`)) continue;
      remember(w, g, 'chat', `Chatted with ${o.name} (${SPECIES[o.species].name}) in the cafe.`, 1);
      g.needs.social = Math.min(1000, g.needs.social + 60);
      if (!g.kid && !o.kid && !g.friends.includes(o.id)) {
        befriend(g, o);
        say(w, g, friendLine(g, o));
      }
    }
  }
}

/** Birthday parties order their cake at the planned time. */
function orderCakes(w: World) {
  for (const party of w.parties) {
    if (party.cakeAt !== w.tick || party.checkedIn < 0 || party.cakeJob !== null) continue;
    const lead = leaderOf(w, party);
    if (lead.state === 'gone') continue;
    const job = postJob(w, 'roomService', party.room, lead.id);
    if (!job) continue;
    party.cakeJob = job.id;
    say(w, lead, 'One birthday cake, please! With candles!', 40);
  }
}

export function updateGuests(w: World) {
  updateWeather(w);
  orderCakes(w);
  for (const g of w.guests) {
    if (g.state === 'gone') continue;
    if (g.say && g.say.until <= w.tick) g.say = null;
    updateGuest(w, g);
    quirkTick(w, g);
  }
  for (const party of w.parties) {
    if (party.checkedIn < 0 || w.guests[party.members[0]].state === 'gone') continue;
    grumbleAboutWaits(w, party);
    const grief = grievance(w, party);
    for (const id of party.members) {
      const g = w.guests[id];
      if (g.state === 'gone') continue;
      if (w.tick % 10 === 0 && g.boost !== 0) g.boost -= Math.sign(g.boost);
      const weatherFan = WEATHER_FANS[w.weather as Weather]?.[g.species] ?? 0;
      g.mood = moodOf(g.needs, grief, g.boost + weatherFan);
      g.moodSum += g.mood;
      g.moodTicks++;
    }
  }
  mingle(w);
  waveAtFans(w);
  if (w.tick % 30 === 0) {
    for (const g of w.guests) if (g.state !== 'gone') g.needsLog.push([g.needs.hunger, g.needs.energy, g.needs.hygiene, g.needs.fun, g.needs.social]);
    const here = w.guests.filter((g) => g.state !== 'gone' && w.parties[g.party].checkedIn >= 0);
    w.moodLog.push(here.length ? Math.floor(here.reduce((a, g) => a + g.mood, 0) / here.length) : 0);
  }
  for (const booking of dueNow(w)) {
    const ready = w.rooms.filter((r) => r.state === 'ready');
    if (ready.length === 0 || (w.deskQueue.length >= 6 && !booking.group)) {
      booking.status = 'turnedAway';
      continue;
    }
    booking.status = 'arrived';
    const party = bookParty(w, pick(w, ready).index, false, booking.group);
    if (w.weather === 'rainy') for (const id of party.members) soak(w, w.guests[id]);
  }
}

/** After the detectors run: guests notice robot trouble near them. */
export function guestsNotice(w: World) {
  witness(w);
}

/** The need that has run lowest, for the panels. */
export function lowestNeed(g: Guest): Need {
  return (Object.keys(g.needs) as Need[]).reduce((a, b) => (g.needs[b] < g.needs[a] ? b : a));
}
