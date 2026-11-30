// Guests and each other, and guests and the staff: friends made in the cafe drop by each
// other's rooms, furious guests march down to the front desk to complain, and guests wave at the
// robot who looked after them best.

import { PLACES } from './hotel';
import { roll as rollStream } from './rng';
import { SPECIES } from './species';
import type { Guest, World } from './types';

const roll = (w: World, n: number) => rollStream(w, 'guestRng', n);

/** Two guests who chatted in the cafe become friends. */
export function befriend(a: Guest, b: Guest) {
  if (!a.friends.includes(b.id)) a.friends.push(b.id);
  if (!b.friends.includes(a.id)) b.friends.push(a.id);
}

/** A friend who is in their room and awake, someone worth knocking on the door for. */
export function friendToVisit(w: World, g: Guest): Guest | null {
  for (const id of g.friends) {
    const f = w.guests[id];
    if (f.state === 'inRoom' && !(f.busy && (f.activity === 'sleep' || f.activity === 'nap' || f.activity === 'bath'))) return f;
  }
  return null;
}

/** Whether a lonely guest decides to drop in on a friend instead of whatever they'd do next. */
export function wantsToVisit(w: World, g: Guest): boolean {
  return !g.kid && g.needs.social < 650 && roll(w, 100) < 35;
}

/** Where a visit takes place: just inside the friend's room. */
export function visitSpot(w: World, friend: Guest): { floor: number; x: number } {
  const room = w.rooms[w.parties[friend.party].room];
  return { floor: room.floor, x: room.x0 + 3 };
}

/** A guest this unhappy, kept waiting this long, goes to complain in person. */
export const COMPLAIN_MOOD = 25;
export const COMPLAIN_WAIT = 120;

/** Where complaints are made. */
export const COMPLAINT_SPOT = PLACES.desk + 1;

export const COMPLAINT_LINES = [
  'I would like to speak to the manager. Oh. You ARE the manager?',
  'I have been waiting for {what} since {time}!',
  'Is this a hotel or a waiting room?',
];

export const DESK_REPLIES = [
  'The desk robot apologised fourteen times and offered a mint.',
  'The desk robot promised to "escalate it to the elevator". Not sure that helps.',
  'The desk robot gave us a coupon for one free hug.',
];

/** Guests passing the robot who served them well wave hello, once an hour at most. */
export function waveAtFans(w: World) {
  if (w.tick % 5 !== 0) return;
  const hour = Math.floor(w.tick / 60);
  for (const g of w.guests) {
    if (g.fan === null || g.state === 'gone' || g.lift > 0 || g.busy) continue;
    const r = w.robots[g.fan];
    if (r.riding || r.floor !== g.floor || Math.abs(r.x - g.x) > 1) continue;
    const key = `wave:${hour}`;
    if (g.seen.includes(key)) continue;
    g.seen.push(key);
    g.say = { text: `Hi ${r.name}!`, until: w.tick + 15 };
    if (!r.say) r.say = { text: 'Beep boop! Hello!', until: w.tick + 15 };
  }
}

/** A species-flavoured line for a guest who just made a friend. */
export function friendLine(g: Guest, friend: Guest): string {
  return `${SPECIES[g.species].cheer} A new friend: ${friend.name}!`;
}
