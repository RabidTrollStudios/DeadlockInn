// Detectors. They watch and report; they never fix anything.
//   Deadlock:   a cycle in the wait-for graph (A waits for something B has, B for something A has).
//   Livelock:   a robot keeps moving but gets nowhere.
//   Starvation: a robot keeps waiting while the thing it wants is handed to others again and again.
// Double deliveries are reported by finishJob in guests.ts, the moment they happen.

import type { Robot, World } from './types';

export const LIVELOCK_WINDOW = 40;
export const LIVELOCK_MOVES = 12;
export const STARVE_TICKS = 180;
export const STARVE_GRANTS = 3;

/** The robot this one is waiting on, if any. Every robot waits on at most one other. */
export function waitsOn(w: World, r: Robot): Robot | null {
  const wait = r.waitingOn;
  if (!wait) return null;
  if ('thing' in wait) {
    const holder = w.things[wait.thing].holder;
    return holder === null || holder === r.id ? null : w.robots[holder];
  }
  return w.robots.find((o) => o.id !== r.id && o.floor === r.floor && o.x === wait.cell) ?? null;
}

/** Every cycle in the wait-for graph, each as robot ids starting from the lowest. */
export function findCycles(w: World): number[][] {
  const cycles: number[][] = [];
  const done = new Set<number>();
  for (const start of w.robots) {
    const path: number[] = [];
    let r: Robot | null = start;
    while (r && !done.has(r.id) && !path.includes(r.id)) {
      path.push(r.id);
      r = waitsOn(w, r);
    }
    if (r && path.includes(r.id)) {
      const cycle = path.slice(path.indexOf(r.id));
      const low = cycle.indexOf(Math.min(...cycle));
      cycles.push([...cycle.slice(low), ...cycle.slice(0, low)]);
    }
    path.forEach((id) => done.add(id));
  }
  return cycles;
}

function waitText(w: World, r: Robot): string {
  const wait = r.waitingOn!;
  const holds = r.holding.length ? `holds the ${r.holding.join(' and the ')} and ` : '';
  if ('thing' in wait) return `${r.name} ${holds}waits for the ${wait.thing}`;
  const other = waitsOn(w, r);
  return `${r.name} ${holds}waits for ${other ? other.name : 'someone'} to get out of the corridor`;
}

export function detect(w: World) {
  w.cycles = findCycles(w);
  for (const cycle of w.cycles) {
    const key = `deadlock:${cycle.join(',')}`;
    if (w.seen[key]) continue;
    w.seen[key] = true;
    const robots = cycle.map((id) => w.robots[id]);
    const things = robots.flatMap((r) => (r.waitingOn && 'thing' in r.waitingOn ? [r.waitingOn.thing] : ['corridor']));
    w.incidents.push({ tick: w.tick, kind: 'deadlock', robots: cycle, things, text: robots.map((r) => waitText(w, r)).join('; ') + '.' });
    for (const r of robots) r.say = { text: r.id === cycle[0] ? 'You move first!' : 'No, YOU move!', until: w.tick + 40 };
  }

  w.livelocked = [];
  for (const r of w.robots) {
    if (r.waitingOn || w.tick - r.progressTick < LIVELOCK_WINDOW) continue;
    const recent = r.moves.filter((t) => t > w.tick - LIVELOCK_WINDOW).length;
    if (recent < LIVELOCK_MOVES) continue;
    w.livelocked.push(r.id);
    const key = `livelock:${r.id}:${r.progressTick}`;
    if (w.seen[key]) continue;
    w.seen[key] = true;
    // One report per dance: a partner's recent report already covers this robot.
    if (w.incidents.some((i) => i.kind === 'livelock' && w.tick - i.tick < LIVELOCK_WINDOW && i.robots.includes(r.id))) continue;
    // Partners: robots close by that haven't got anywhere lately either.
    const partners = w.robots.filter((o) => o !== r && o.floor === r.floor && Math.abs(o.x - r.x) <= 8 && w.tick - o.progressTick >= LIVELOCK_WINDOW / 2);
    w.incidents.push({
      tick: w.tick,
      kind: 'livelock',
      robots: [r.id, ...partners.map((p) => p.id)],
      things: ['corridor'],
      text: `${r.name} has been busy for ${w.tick - r.progressTick} ticks without getting anywhere${partners.length ? `, dancing with ${partners.map((p) => p.name).join(' and ')}` : ''}.`,
    });
  }

  w.starving = [];
  for (const r of w.robots) {
    const wait = r.waitingOn;
    if (!wait || !('thing' in wait)) continue;
    const served = w.things[wait.thing].grants - r.seenGrants;
    if (w.tick - r.waitSince < STARVE_TICKS || served < STARVE_GRANTS) continue;
    w.starving.push(r.id);
    const key = `starve:${r.id}:${r.waitSince}`;
    if (w.seen[key]) continue;
    w.seen[key] = true;
    w.incidents.push({
      tick: w.tick,
      kind: 'starvation',
      robots: [r.id],
      things: [wait.thing],
      text: `${r.name} has waited ${w.tick - r.waitSince} ticks for the ${wait.thing} while it was handed to others ${served} times.`,
    });
    r.say = { text: 'Hello? Anyone? I was waiting...', until: w.tick + 40 };
  }
}
