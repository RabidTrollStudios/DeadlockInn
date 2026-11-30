// What each leaf of a behavior tree does. Leaves act on the world right away, in turn order,
// except walking: robots say where they step during their turn, and everyone steps together
// at the end of the tick (see world.ts). That keeps two robots meeting in the corridor fair.

import { CAR_TICKS, isNarrow, JOBS, PLACES, SHAFT_X } from './hotel';
import { finishJob } from './guests';
import type { Job, Robot, Status, ThingId, TreeNode, World } from './types';
import { THINGS } from './types';

const POLITE = ['After you!', 'No, after YOU!'];

export function runLeaf(node: TreeNode, r: Robot, w: World): Status {
  const d = node.def;
  const mem = (r.mem[node.id] ??= {});
  switch (node.kind) {
    case 'WalkTo':
      return walkTo(r, w, String(d.to), d.ifBlocked === 'backUp', mem);
    case 'WaitFor':
      return waitFor(r, w, d.thing as ThingId);
    case 'LetGo':
      return letGo(r, w, d.thing as ThingId);
    case 'RideTo':
      return rideTo(r, w, String(d.floor));
    case 'ReadBoard':
      return readBoard(r, w, String(d.job), mem);
    case 'TakeJob':
      return takeJob(r, w);
    case 'PickUp':
      return pickUp(r, w, mem);
    case 'DoJob':
      return doJob(r, w, mem);
    case 'Wait':
      mem.left ??= Number(d.ticks);
      return mem.left-- > 0 ? 'running' : 'success';
    case 'Say':
      say(r, w, String(d.text));
      return 'success';
    case 'HasJob':
      return r.job !== null ? 'success' : 'failure';
    case 'Holding':
      return r.holding.includes(d.thing as ThingId) ? 'success' : 'failure';
  }
  return 'failure';
}

export function say(r: Robot, w: World, text: string, ticks = 20) {
  r.say = { text, until: w.tick + ticks };
}

export function jobOf(r: Robot, w: World): Job | null {
  const id = r.job ?? r.spotted;
  return id === null ? null : w.jobs[id];
}

/** Where a named place is: `{floor, x}`, or null if it makes no sense right now. */
export function placeOf(to: string, r: Robot, w: World): { floor: number; x: number } | null {
  if (to === 'elevator') return { floor: r.floor, x: SHAFT_X };
  if (to in PLACES) return { floor: 0, x: PLACES[to] };
  if ((THINGS as string[]).includes(to)) {
    const t = w.things[to as ThingId];
    return t.carriedBy === r.id ? { floor: r.floor, x: r.x } : { floor: t.floor, x: t.x };
  }
  const job = jobOf(r, w);
  if (!job) return null;
  const room = w.rooms[job.room];
  const spec = JOBS[job.kind];
  const spot = to === 'pickup' ? spec.pickup : to === 'dropoff' ? spec.dropoff : to === 'room' ? 'room' : null;
  if (spot === null) return null;
  if (spot === 'room') return { floor: room.floor, x: room.door };
  return { floor: 0, x: PLACES[spot] };
}

/** True if a robot may not step into cell `x` this tick. */
export function cellBlocked(w: World, r: Robot, x: number): boolean {
  if (!isNarrow(r.floor, x)) return false;
  const here = w.occ[x];
  const claimed = w.claims[x];
  return (here !== undefined && here !== r.id) || (claimed !== undefined && claimed !== r.id);
}

function step(r: Robot, w: World, x: number) {
  if (isNarrow(r.floor, x)) w.claims[x] = r.id;
  r.moveTo = x;
}

function walkTo(r: Robot, w: World, to: string, polite: boolean, mem: Record<string, number>): Status {
  const target = placeOf(to, r, w);
  if (!target || target.floor !== r.floor || r.riding) return 'failure';
  if (mem.pause > 0) {
    mem.pause--;
    return 'running';
  }
  if (mem.backing > 0) {
    const back = r.x - (mem.dir ?? r.dir);
    mem.backing--;
    if (!cellBlocked(w, r, back)) step(r, w, back);
    if (mem.backing === 0) mem.pause = 2;
    return 'running';
  }
  if (r.x === target.x) {
    r.progressTick = w.tick;
    return 'success';
  }
  const dir = Math.sign(target.x - r.x);
  r.dir = dir;
  const next = r.x + dir;
  if (cellBlocked(w, r, next)) {
    if (polite) {
      // Politely make room: back up two cells, wait two ticks, try again. Always the same.
      say(r, w, POLITE[r.id % 2], 6);
      mem.dir = dir;
      mem.backing = 2;
      return walkTo(r, w, to, polite, mem);
    }
    setWait(r, w, { cell: next });
    return 'running';
  }
  step(r, w, next);
  return 'running';
}

function setWait(r: Robot, w: World, target: { thing: ThingId } | { cell: number }) {
  const same =
    r.waitingOn !== null &&
    ('thing' in target ? 'thing' in r.waitingOn && r.waitingOn.thing === target.thing : 'cell' in r.waitingOn && r.waitingOn.cell === target.cell);
  if (!same) {
    r.waitSince = w.tick;
    r.seenGrants = 'thing' in target ? w.things[target.thing].grants : 0;
  }
  r.waitingOn = target;
}

function waitFor(r: Robot, w: World, thing: ThingId): Status {
  if (!w.things[thing]) return 'failure';
  if (r.holding.includes(thing)) return 'success';
  // Handed over at the end of the tick, by world.ts, to the best robot that is waiting.
  setWait(r, w, { thing });
  return 'running';
}

function letGo(r: Robot, w: World, thing: ThingId): Status {
  if (!r.holding.includes(thing)) return 'failure';
  const t = w.things[thing];
  r.holding = r.holding.filter((h) => h !== thing);
  t.holder = null;
  if (t.carriedBy === r.id) {
    t.carriedBy = null;
    t.floor = r.floor;
    t.x = r.x;
  }
  return 'success';
}

function moveCar(w: World, toward: number) {
  const car = w.car;
  car.dir = Math.sign(toward - car.floor);
  if (++car.timer >= CAR_TICKS) {
    car.floor += car.dir;
    car.timer = 0;
  }
}

function rideTo(r: Robot, w: World, floorArg: string): Status {
  if (!r.holding.includes('elevator') || r.x !== SHAFT_X) {
    say(r, w, 'I need the elevator first!');
    return 'failure';
  }
  let floor: number;
  if (floorArg === 'ground') floor = 0;
  else if (floorArg === 'room') {
    const job = jobOf(r, w);
    if (!job) return 'failure';
    floor = w.rooms[job.room].floor;
  } else floor = Number(floorArg);
  const car = w.car;
  if (!r.riding) {
    if (car.floor !== r.floor) {
      moveCar(w, r.floor);
      return 'running';
    }
    if (r.floor === floor) return 'success';
    r.riding = true;
  }
  if (car.floor === floor && car.timer === 0) {
    r.riding = false;
    car.dir = 0;
    r.progressTick = w.tick;
    return 'success';
  }
  moveCar(w, floor);
  r.floor = car.floor;
  return 'running';
}

function readBoard(r: Robot, w: World, kind: string, mem: Record<string, number>): Status {
  if (mem.reading) return 'success';
  // Look now, write your name later: someone else can read the same line in between.
  const job = w.jobs.find((j) => j.kind === kind && j.claimedBy === null && !j.done && j.posted <= w.tick);
  if (!job) return 'failure';
  r.spotted = job.id;
  mem.reading = 1;
  return 'running';
}

function takeJob(r: Robot, w: World): Status {
  if (r.spotted === null) return 'failure';
  const job = w.jobs[r.spotted];
  job.claimedBy = r.id;
  job.claims++;
  r.job = job.id;
  r.spotted = null;
  return 'success';
}

function at(r: Robot, w: World, place: string): boolean {
  const p = placeOf(place, r, w);
  return p !== null && p.floor === r.floor && p.x === r.x && !r.riding;
}

function carriesAll(r: Robot, w: World, needs: ThingId[]): boolean {
  return needs.every((t) => w.things[t].carriedBy === r.id);
}

function pickUp(r: Robot, w: World, mem: Record<string, number>): Status {
  const job = r.job === null ? null : w.jobs[r.job];
  if (!job || !JOBS[job.kind].pickup || r.cargo === job.id || !at(r, w, 'pickup')) return 'failure';
  const needs = JOBS[job.kind].needs;
  if (!carriesAll(r, w, needs)) {
    say(r, w, `Where do I put it? I need the ${needs.join(' and ')}!`);
    return 'failure';
  }
  mem.t = (mem.t ?? 0) + 1;
  if (mem.t < 3) return 'running';
  r.cargo = job.id;
  return 'success';
}

function doJob(r: Robot, w: World, mem: Record<string, number>): Status {
  const job = r.job === null ? null : w.jobs[r.job];
  if (!job || !at(r, w, 'dropoff')) return 'failure';
  const spec = JOBS[job.kind];
  if ((spec.pickup && r.cargo !== job.id) || !carriesAll(r, w, spec.needs)) {
    say(r, w, `I can't ${spec.label.toLowerCase()} without the right things!`);
    return 'failure';
  }
  mem.t = (mem.t ?? 0) + 1;
  if (mem.t < spec.work) return 'running';
  finishJob(w, job, r);
  r.job = null;
  r.cargo = null;
  r.jobsDone++;
  r.proudUntil = w.tick + 8;
  r.progressTick = w.tick;
  return 'success';
}
