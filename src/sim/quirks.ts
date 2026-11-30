// Species quirks: the little habits that make guests trouble for each other and for the robots.
// Bears and pigs snore, owls hoot through the night, raccoons raid the minibar next door, and
// cats knock towels into the tub (which means the room rings for more towels).

import type { Guest, Room, World } from './types';
import { roll as rollStream } from './rng';
import { SPECIES } from './species';

const roll = (w: World, n: number) => rollStream(w, 'guestRng', n);

/** The rooms either side of this one on the same floor. */
export function neighbours(w: World, room: Room): Room[] {
  return w.rooms.filter((r) => r.floor === room.floor && Math.abs(r.index - room.index) === 1);
}

function asleepIn(w: World, room: Room): Guest[] {
  if (room.party === null) return [];
  return w.parties[room.party].members.map((id) => w.guests[id]).filter((g) => g.state === 'inRoom' && g.busy && g.activity === 'sleep');
}

function roomOf(w: World, g: Guest): Room {
  return w.rooms[w.parties[g.party].room];
}

function note(g: Guest, key: string, w: World, text: string, weight: number) {
  if (g.seen.includes(key)) return;
  g.seen.push(key);
  g.diary.push({ tick: w.tick, kind: 'restless', text, weight });
}

/** Noise through the wall: sleepers next door lose a little sleep and remember who did it. */
function disturb(w: World, noisy: Guest, text: string) {
  const night = Math.floor((w.tick + 600) / 1440);
  for (const room of neighbours(w, roomOf(w, noisy))) {
    for (const sleeper of asleepIn(w, room)) {
      sleeper.needs.energy = Math.max(0, sleeper.needs.energy - 4);
      note(sleeper, `noise:${noisy.id}:${night}`, w, text.replace('{who}', SPECIES[noisy.species].name), 3);
    }
  }
}

/** Runs each guest's quirk for this tick. Called after guests move and act. */
export function quirkTick(w: World, g: Guest) {
  sleepwalk(w, g);
  if (g.state !== 'inRoom' || !g.busy) return;
  switch (g.species) {
    case 'bear':
    case 'pig':
      if (g.activity === 'sleep' && w.tick % 3 === 0) disturb(w, g, 'The {who} next door snored like a leaf blower all night.');
      break;
    case 'owl':
      if ((g.activity === 'guitar' || g.activity === 'phone') && w.tick % 3 === 0) disturb(w, g, 'Someone next door hooted until three in the morning. An {who}, apparently.');
      break;
    case 'fox':
    case 'bunny':
      if (g.activity === 'dance' && w.tick % 4 === 0) disturb(w, g, 'The {who} next door had a dance party. At night. Alone.');
      break;
    case 'cat':
      if (g.activity === 'gaze' && w.tick === g.until - 1 && roll(w, 100) < 35) {
        const room = roomOf(w, g);
        if (room.towels > 0) {
          room.towels--;
          note(g, `towel:${w.tick}`, w, 'Knocked a towel into the tub. On purpose. Would do it again.', 2);
          g.say = { text: '*pushes towel off rack*', until: w.tick + 20 };
        }
      }
      break;
  }
}

/**
 * A raccoon with an empty minibar checks next door's first. Returns true if it found a snack,
 * which then counts as its own.
 */
export function raidNextDoor(w: World, g: Guest): boolean {
  if (g.species !== 'raccoon') return false;
  const room = roomOf(w, g);
  for (const other of neighbours(w, room)) {
    if (other.party === null || other.minibar === 0) continue;
    other.minibar--;
    room.minibar++;
    const victim = w.guests[w.parties[other.party].members[0]];
    note(victim, `raid:${g.id}`, w, 'Someone ate our minibar snacks. Tiny pawprints everywhere. Suspicious.', 4);
    note(g, `raided:${other.index}`, w, `Borrowed a snack from room ${other.number}. They will never know.`, 3);
    g.say = { text: '*sneaks next door*', until: w.tick + 20 };
    return true;
  }
  return false;
}

/** Now and then a sleeping sloth or bunny gets up and sleepwalks down the hall, then back to bed. */
function sleepwalk(w: World, g: Guest) {
  if (g.species !== 'sloth' && g.species !== 'bunny') return;
  if (g.state !== 'inRoom' || !g.busy || g.activity !== 'sleep') return;
  const room = roomOf(w, g);
  const key = `sleepwalk:${Math.floor((w.tick + 600) / 1440)}`;
  if (g.x === room.x0 && !g.seen.includes(key) && roll(w, 2000) === 0) {
    g.seen.push(key);
    g.diary.push({ tick: w.tick, kind: 'restless', text: 'Woke up in the hallway in my pyjamas. Again.', weight: 3 });
    g.x = room.x0 + 4;
    g.say = { text: 'zzz... more pancakes... zzz', until: w.tick + 30 };
  }
}
