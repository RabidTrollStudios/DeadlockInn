// Guests: they check in, wander between their room and the lobby cafe, sleep, watch TV, ring
// for things, and write a review on the way out. Guests never queue with the robots: they have
// their own lift and never use the service corridor.

import { CLEANING, clockOf, JOBS, LIFT_TICKS, LIFT_X, PLACES, ROOM_SPOTS } from './hotel';
import { roll } from './rng';
import type { Guest, Job, JobKind, Robot, World } from './types';

export const SPECIES: Record<string, string> = {
  duck: 'Quackenbush',
  bunny: 'Hopsworth',
  bear: 'Grizzlewick',
  cat: 'Whiskerton',
  frog: 'Ribbitson',
  owl: 'Hootington',
  pig: 'Oinkley',
  fox: 'Foxworthy',
};
const FIRST = ['Mabel', 'Otis', 'Pip', 'Gus', 'Hazel', 'Waldo', 'Peaches', 'Bertie', 'Noodle', 'Clementine', 'Barnaby', 'Fig', 'Lulu', 'Archie'];

/** What a guest can do in their room, and for how long (min, extra). */
const ACTIVITIES: Record<string, [number, number]> = {
  tv: [40, 80],
  read: [30, 60],
  bath: [20, 20],
  snack: [10, 20],
  pace: [10, 15],
};

const g_roll = (w: World, n: number) => roll(w, 'guestRng', n);

function pick<T>(w: World, list: T[]): T {
  return list[g_roll(w, list.length)];
}

export function spawnGuest(w: World, room: number, settled: boolean): Guest {
  const species = pick(w, Object.keys(SPECIES));
  const r = w.rooms[room];
  const g: Guest = {
    id: w.guests.length,
    name: `${pick(w, FIRST)} ${SPECIES[species]}`,
    species,
    room,
    floor: settled ? r.floor : 0,
    x: settled ? r.x0 + 2 : PLACES.door,
    dir: -1,
    state: settled ? 'inRoom' : 'arriving',
    activity: settled ? 'tv' : 'walk',
    until: 0,
    checkout: w.tick + 300 + g_roll(w, 700),
    lift: 0,
    jobs: [],
  };
  r.guest = g.id;
  r.state = 'occupied';
  w.guests.push(g);
  return g;
}

/** Posts a job to the board. A delay puts it up later (cleaning goes up one task at a time). */
export function postJob(w: World, kind: JobKind, room: number, guest: number | null, delay = 0): Job | null {
  if (!w.scenario.jobs.includes(kind)) return null;
  const job: Job = { id: w.jobs.length, kind, room, guest, posted: w.tick + delay, claimedBy: null, claims: 0, done: false, doneTick: -1, doneBy: [] };
  w.jobs.push(job);
  if (guest !== null) w.guests[guest].jobs.push(job.id);
  return job;
}

/** Called by DoJob. A job that was already done is a double delivery. */
export function finishJob(w: World, job: Job, r: Robot) {
  job.doneBy.push(r.id);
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
    return;
  }
  job.done = true;
  job.doneTick = w.tick;
  const room = w.rooms[job.room];
  if (CLEANING.includes(job.kind) && room.state === 'dirty') {
    const left = w.jobs.some((j) => j.room === job.room && CLEANING.includes(j.kind) && !j.done && j.posted >= room.dirtySince);
    if (!left) room.state = 'ready';
  }
}

/** Walks toward a spot, taking the guest lift between floors. True on arrival. */
function travel(g: Guest, floor: number, x: number): boolean {
  if (g.floor !== floor) {
    if (g.x !== LIFT_X) {
      g.dir = Math.sign(LIFT_X - g.x);
      g.x += g.dir;
      return false;
    }
    if (++g.lift >= LIFT_TICKS) {
      g.floor += Math.sign(floor - g.floor);
      g.lift = 0;
    }
    return false;
  }
  if (g.x === x) return true;
  g.dir = Math.sign(x - g.x);
  g.x += g.dir;
  return false;
}

function pendingKind(w: World, g: Guest, kind: JobKind): boolean {
  return g.jobs.some((id) => w.jobs[id].kind === kind && !w.jobs[id].done);
}

function chooseActivity(w: World, g: Guest) {
  const { hour } = clockOf(w.tick);
  if (hour >= 22 || hour < 7) {
    g.activity = 'sleep';
    g.until = w.tick + 60;
    return;
  }
  if (g_roll(w, 100) < 8) {
    g.state = 'cafe';
    g.activity = 'walk';
    g.until = 0;
    return;
  }
  const kind = pick(w, Object.keys(ACTIVITIES));
  const [min, extra] = ACTIVITIES[kind];
  g.activity = kind;
  g.until = w.tick + min + g_roll(w, extra);
  const rates = w.scenario.rates;
  if (kind === 'bath' && g_roll(w, 100) < rates.towels && !pendingKind(w, g, 'towels')) postJob(w, 'towels', g.room, g.id);
  if (kind === 'tv' && g_roll(w, 100) < rates.roomService && !pendingKind(w, g, 'roomService')) postJob(w, 'roomService', g.room, g.id);
}

function updateGuest(w: World, g: Guest) {
  const room = w.rooms[g.room];
  switch (g.state) {
    case 'arriving':
      if (travel(g, 0, PLACES.desk)) {
        g.state = 'checkin';
        g.until = w.tick + 4;
      }
      return;
    case 'checkin':
      if (w.tick >= g.until) {
        postJob(w, 'luggage', g.room, g.id);
        g.state = 'toRoom';
      }
      return;
    case 'toRoom':
      if (travel(g, room.floor, room.x0 + 2)) {
        g.state = 'inRoom';
        g.until = 0;
      }
      return;
    case 'inRoom': {
      if (w.tick >= g.checkout && g.activity !== 'sleep') {
        g.state = 'leaving';
        return;
      }
      if (w.tick >= g.until) chooseActivity(w, g);
      if (g.state !== 'inRoom') return;
      if (g.activity === 'pace') {
        const target = room.x0 + (w.tick % 8 < 4 ? 0 : 4);
        if (g.x !== target) g.x += Math.sign(target - g.x);
      } else {
        const spot = room.x0 + (ROOM_SPOTS[g.activity === 'sleep' ? 'bed' : g.activity] ?? 2);
        if (g.x !== spot) {
          g.dir = Math.sign(spot - g.x);
          g.x += g.dir;
        }
      }
      return;
    }
    case 'cafe':
      if (g.activity === 'walk') {
        if (travel(g, 0, PLACES.cafe - 1 + (g.id % 3))) {
          g.activity = 'cocoa';
          g.until = w.tick + 30 + g_roll(w, 30);
        }
      } else if (w.tick >= g.until) {
        g.state = 'toRoom';
      }
      return;
    case 'leaving':
      if (travel(g, 0, PLACES.door)) checkOut(w, g);
      return;
  }
}

function checkOut(w: World, g: Guest) {
  g.state = 'gone';
  const room = w.rooms[g.room];
  room.guest = null;
  room.state = 'dirty';
  room.dirtySince = w.tick;
  w.reviews.push(writeReview(w, g));
  postJob(w, 'laundry', g.room, null);
  let cleaning = 0;
  for (const kind of CLEANING) if (postJob(w, kind, g.room, null, g_roll(w, 4))) cleaning++;
  // Floors with no cleaning robots in this scenario are cleaned by the off-screen day shift.
  if (cleaning === 0) room.state = 'ready';
}

const MISSING: Partial<Record<JobKind, string[]>> = {
  luggage: ['My suitcase is still in the lobby. So is my good mood.', 'Never saw my bags again. Wore the bathrobe all week.'],
  towels: ['Asked for towels. Dried off with the curtains.', 'Rang for towels twice. Air-dried like a raisin.'],
  roomService: ['Ordered soup at six. It is now tomorrow.', 'My sandwich is still on its way, I assume.'],
};
const DOUBLE: Partial<Record<JobKind, string>> = {
  luggage: 'Two robots brought my one suitcase. They argued the whole way up.',
  towels: 'Got two towel deliveries and a robot argument. I now own a towel fort.',
  roomService: 'Two soups arrived at once. I did not ask questions.',
};
const HAPPY = [
  'Spotless! The little robots waved at me.',
  'Five stars. A robot complimented my hat.',
  'Cozy bed, beeping friends. Would stay again.',
  'The elevator robots are adorable. Ten out of ten.',
];

function writeReview(w: World, g: Guest) {
  let stars = 10;
  const lines: string[] = [];
  for (const id of g.jobs) {
    const job = w.jobs[id];
    if (!job.done) {
      stars -= 3;
      lines.push(pick(w, MISSING[job.kind] ?? ['Something never came.']));
    } else if (job.doneBy.length > 1) {
      lines.push(DOUBLE[job.kind] ?? 'Got everything twice.');
    } else if (job.doneTick - job.posted > 150) {
      stars -= 1;
      lines.push('Slow service, but very polite about it.');
    }
  }
  if (lines.length === 0) lines.push(pick(w, HAPPY));
  return {
    tick: w.tick,
    guest: g.name,
    species: g.species,
    room: w.rooms[g.room].number,
    stars: Math.max(2, stars) / 2,
    text: lines[0],
  };
}

export function updateGuests(w: World) {
  for (const g of w.guests) if (g.state !== 'gone') updateGuest(w, g);
  if (g_roll(w, 1000) < w.scenario.rates.arrive) {
    const ready = w.rooms.filter((r) => r.state === 'ready');
    if (ready.length > 0) spawnGuest(w, pick(w, ready).index, false);
  }
}
