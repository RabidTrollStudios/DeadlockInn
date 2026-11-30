// The world and its tick. One tick is one game minute:
//   1. guests move and ring for things,
//   2. robots take turns in a seeded random order, each ticking its tree once,
//   3. everyone who said they'd step, steps,
//   4. waiting robots are handed the things they asked for,
//   5. the detectors look for trouble.
// The turn order stands in for a thread scheduler: the same trees can be fine on one seed and
// stuck on another, but a given seed always plays out the same way, tick for tick.

import { runLeaf } from './actions';
import { loadTree, tickNode } from './bt';
import { detect } from './detect';
import { planDay } from './bookings';
import { bookParty, guestsNotice, updateGuests } from './guests';
import { FLOORS, isNarrow, ROOMS_PER_FLOOR, roomLayout, THING_HOME } from './hotel';
import { shuffled, streamSeed } from './rng';
import { scenarioById } from './scenarios';
import { TREES } from './trees';
import type { Robot, Room, ScenarioDef, Thing, ThingId, World } from './types';
import { THINGS } from './types';

/** A fresh world for a level (by id, or a level definition of your own). */
export function createWorld(level: string | ScenarioDef, seed?: number): World {
  const scenario = typeof level === 'string' ? scenarioById(level) : level;
  const s = seed ?? scenario.seed;
  const things = {} as Record<ThingId, Thing>;
  for (const id of THINGS) {
    const home = id === 'elevator' ? 0 : THING_HOME[id];
    things[id] = { id, holder: null, floor: 0, x: home, carriedBy: null, grants: 0 };
  }
  const rooms: Room[] = [];
  for (let i = 0; i < (FLOORS - 1) * ROOMS_PER_FLOOR; i++) {
    const l = roomLayout(i);
    rooms.push({ index: i, number: l.number, floor: l.floor, x0: l.x0, door: l.door, party: null, state: 'ready', dirtySince: 0, towels: 0, minibar: 0 });
  }
  const w: World = {
    scenario,
    seed: s,
    tick: 0,
    sched: streamSeed(s, 1),
    guestRng: streamSeed(s, 2),
    robots: scenario.robots.map((spec, id) => makeRobot(id, spec.name, spec.role, spec.tree, spec.priority ?? 1, spec.floor, spec.x)),
    things,
    car: { floor: 0, timer: 0, dir: 0 },
    jobs: [],
    rooms,
    guests: [],
    parties: [],
    deskQueue: [],
    deskBusyUntil: 0,
    reviews: [],
    moodLog: [],
    weather: 'sunny',
    bookings: [],
    incidents: [],
    turnOrder: [],
    occ: {},
    claims: {},
    cycles: [],
    livelocked: [],
    starving: [],
    seen: {},
  };
  const free = shuffled(rooms.map((r) => r.index), w, 'guestRng');
  for (let i = 0; i < scenario.startParties; i++) bookParty(w, free[i], true);
  planDay(w);
  return w;
}

function makeRobot(id: number, name: string, role: string, tree: string, priority: number, floor: number, x: number): Robot {
  return {
    id,
    name,
    role,
    priority,
    floor,
    x,
    dir: 1,
    tree: loadTree(TREES[tree]),
    mem: {},
    lastStatus: {},
    lastTick: {},
    active: -1,
    holding: [],
    waitingOn: null,
    waitSince: 0,
    seenGrants: 0,
    job: null,
    spotted: null,
    cargo: null,
    riding: false,
    moveTo: null,
    say: null,
    mood: 'idle',
    proudUntil: -1,
    progressTick: 0,
    moves: [],
    jobsDone: 0,
    notes: [],
  };
}

export function step(w: World) {
  updateGuests(w);

  w.occ = {};
  w.claims = {};
  for (const r of w.robots) if (isNarrow(r.floor, r.x)) w.occ[r.x] = r.id;

  w.turnOrder = shuffled(w.robots.map((r) => r.id), w, 'sched');
  for (const id of w.turnOrder) {
    const r = w.robots[id];
    r.moveTo = null;
    r.active = -1;
    if (r.waitingOn && 'cell' in r.waitingOn) r.waitingOn = null;
    if (r.say && r.say.until <= w.tick) r.say = null;
    tickNode(r.tree, r, w, runLeaf);
  }

  for (const r of w.robots) {
    if (r.moveTo === null) continue;
    r.dir = Math.sign(r.moveTo - r.x) || r.dir;
    r.x = r.moveTo;
    r.moves.push(w.tick);
    if (r.moves.length > 40) r.moves.shift();
  }

  carryThings(w);
  handOut(w);
  carryThings(w);
  detect(w);
  guestsNotice(w);
  setMoods(w);
  w.tick++;
}

/** Things travel with whoever holds them, once that robot has reached them. */
function carryThings(w: World) {
  for (const r of w.robots) {
    for (const id of r.holding) {
      const t = w.things[id];
      if (id === 'elevator') continue;
      if (t.carriedBy === null && t.floor === r.floor && t.x === r.x) t.carriedBy = r.id;
      if (t.carriedBy === r.id) {
        t.floor = r.floor;
        t.x = r.x;
      }
    }
  }
  w.things.elevator.floor = w.car.floor;
}

/**
 * Hands each free thing to the robot that should get it next: highest priority first, then
 * whoever has waited longest, then whoever went first this tick.
 */
function handOut(w: World) {
  const turn: Record<number, number> = {};
  w.turnOrder.forEach((id, i) => (turn[id] = i));
  for (const id of THINGS) {
    const t = w.things[id];
    if (t.holder !== null) continue;
    let best: Robot | null = null;
    for (const r of w.robots) {
      if (!r.waitingOn || !('thing' in r.waitingOn) || r.waitingOn.thing !== id) continue;
      if (
        !best ||
        r.priority > best.priority ||
        (r.priority === best.priority && (r.waitSince < best.waitSince || (r.waitSince === best.waitSince && turn[r.id] < turn[best.id])))
      )
        best = r;
    }
    if (!best) continue;
    t.holder = best.id;
    t.grants++;
    best.holding.push(id);
    best.waitingOn = null;
    best.progressTick = w.tick;
  }
}

function setMoods(w: World) {
  const inCycle = new Set(w.cycles.flat());
  for (const r of w.robots) {
    if (inCycle.has(r.id)) r.mood = 'angry';
    else if (w.livelocked.includes(r.id)) r.mood = 'dizzy';
    else if (w.starving.includes(r.id)) r.mood = 'sad';
    else if (r.waitingOn) r.mood = w.tick - r.waitSince > 60 ? 'worried' : 'waiting';
    else if (r.proudUntil > w.tick) r.mood = 'proud';
    else if (r.job === null && r.moveTo === null) r.mood = 'idle';
    else r.mood = 'happy';
  }
}

/** Runs until the given tick (or the end of the shift). */
export function runTo(w: World, tick: number) {
  const end = Math.min(tick, w.scenario.ticks);
  while (w.tick < end) step(w);
}

/** A short fingerprint of everything that matters, for checking two runs are the same. */
export function hashWorld(w: World): string {
  const parts = [
    w.tick,
    w.sched,
    w.guestRng,
    w.car.floor,
    w.car.timer,
    w.robots.map((r) => [r.floor, r.x, r.holding.join('+'), r.waitingOn ? JSON.stringify(r.waitingOn) : '', r.job, r.cargo, r.active, r.riding ? 1 : 0]),
    THINGS.map((id) => [w.things[id].holder, w.things[id].floor, w.things[id].x, w.things[id].carriedBy]),
    w.jobs.map((j) => [j.claimedBy, j.claims, j.done ? 1 : 0, j.doneBy.length]),
    w.guests.map((g) => [g.state, g.floor, g.x, g.activity, g.busy ? 1 : 0, g.mood, g.needs.hunger, g.needs.energy]),
    w.rooms.map((r) => [r.party, r.state, r.towels, r.minibar]),
    w.deskQueue,
    w.incidents.length,
  ];
  const text = JSON.stringify(parts);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Shift summary for the report and the shift script. */
export function summary(w: World) {
  const count = (k: string) => w.incidents.filter((i) => i.kind === k).length;
  const stars = w.reviews.length ? w.reviews.reduce((a, r) => a + r.stars, 0) / w.reviews.length : 0;
  const here = w.guests.filter((g) => g.state !== 'gone');
  const mood = here.length ? here.reduce((a, g) => a + g.mood, 0) / here.length : 0;
  return {
    jobsDone: w.jobs.filter((j) => j.done).length,
    jobsPosted: w.jobs.length,
    deadlocks: count('deadlock'),
    livelocks: count('livelock'),
    starvations: count('starvation'),
    doubles: count('double'),
    firstIncident: w.incidents[0]?.tick ?? -1,
    reviews: w.reviews.length,
    stars: Math.round(stars * 10) / 10,
    guests: here.length,
    mood: Math.round(mood),
    witnessed: w.guests.reduce((a, g) => a + g.diary.filter((d) => d.kind === 'witness').length, 0),
  };
}

