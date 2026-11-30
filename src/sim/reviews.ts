// Reviews, written by the party's leader on the way out. Stars come from how everyone in the
// party felt over the stay. The words come from the party's diaries: the most memorable moments,
// told in the species' own voice.

import { moodWord } from './life';
import { managerReply } from './news';
import { roll as rollStream } from './rng';
import { DRAMA_TAKE, SPECIES } from './species';
import type { DiaryEntry, DiaryKind, Party, Review, World } from './types';

const roll = (w: World, n: number) => rollStream(w, 'guestRng', n);
const pick = <T>(w: World, list: T[]): T => list[roll(w, list.length)];

/** How each kind of memory reads when it makes it into a review. `{t}` is the diary text. */
const FRAME: Record<DiaryKind, string[]> = {
  double: ['{t} Honestly the best entertainment of the trip.', '{t} We now have a lot of {thing}.'],
  witness: ['{t}', 'Highlight of the stay: {lt}', 'Not sure what was going on, but {lt}'],
  missing: ['{t} Not great.', '{t} We are still a little sad about it.'],
  waited: ['{t}', '{t} The robots were very sorry about it.'],
  queue: ['{t} The robot at the desk had nice manners, at least.'],
  served: ['{t}', 'Great service: {lt}'],
  meal: ['{t} Delicious.', '{t} Five stars for that alone.'],
  chat: ['{t} Lovely folks here.'],
  unpack: ['{t}'],
  complaint: ['{t}', '{t} At least someone listened.'],
  visit: ['{t} Made a friend for life.', '{t}'],
  birthday: ['{t} Best birthday ever.', '{t}'],
  checkin: ['{t}'],
  treat: ['{t}'],
  restless: ['{t}'],
};

const PRAISE = [
  'Spotless rooms and the cutest robots.',
  'The bed was comfy and the robots beeped politely.',
  'Would stay again. A robot complimented my hat.',
  'Quiet, cozy, and the elevator robot hummed a little tune.',
];

/** A headline for the review, from its most memorable moment. */
const TITLES: Partial<Record<DiaryKind, string[]>> = {
  double: ['Two Towels Too Many', 'Double Trouble', 'Twice as Nice?'],
  witness: ['Dinner and a Show', 'Robot Theatre, Free of Charge', 'Came for the Bed, Stayed for the Drama'],
  missing: ['Still Waiting', 'Gone But Not Delivered', 'Where Did It Go?'],
  waited: ['Patience Required', 'Good Things Come Slowly', 'Eventually Lovely'],
  queue: ['The Line Was Long'],
  served: ['Speedy Little Helpers', 'Zoom Zoom Service', 'Beep Beep, Delivered'],
  restless: ['Thin Walls', 'Sleepless in Room Service'],
  treat: ['So Much to Do!', 'Activities Galore'],
  meal: ['Tasty!', 'Room Service Rules'],
  chat: ['Made New Friends'],
  complaint: ['We Had Words With the Desk', 'A Strongly Worded Stay'],
  visit: ['Friends Down the Hall'],
  birthday: ['Happy Birthday to Us', 'Cake Day'],
};

const GLOOM = ['The stay was a bit of a mess.', 'Not the holiday we hoped for.', 'Room was nice. Everything else, less so.'];

/** Diary moments from the whole party, most memorable first; ties go to the earliest. */
export function memorable(w: World, party: Party): DiaryEntry[] {
  const all = party.members.flatMap((id) => w.guests[id].diary);
  return all.filter((d) => d.weight > 0).sort((a, b) => b.weight - a.weight || a.tick - b.tick);
}

/** Average mood over the stay across everyone in the party, 0 to 100. */
export function partyMood(w: World, party: Party): number {
  let sum = 0;
  let ticks = 0;
  for (const id of party.members) {
    sum += w.guests[id].moodSum;
    ticks += w.guests[id].moodTicks;
  }
  return ticks === 0 ? 60 : Math.floor(sum / ticks);
}

/** Stars from mood, in half stars from 1 to 5, minus half a star for anything that never came. */
export function starsFor(mood: number, missing: number): number {
  const halves = Math.round(mood / 10);
  return Math.max(2, Math.min(10, halves) - missing) / 2;
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function frame(w: World, d: DiaryEntry): string {
  const thing = d.text.match(/the (\w+)/)?.[1] ?? 'stuff';
  return pick(w, FRAME[d.kind]).replace('{t}', d.text).replace('{lt}', lowerFirst(d.text)).replace('{thing}', thing);
}

export function writeReview(w: World, party: Party): Review {
  const lead = w.guests[party.members[0]];
  const sp = SPECIES[lead.species];
  const moments = memorable(w, party);
  const missing = moments.filter((d) => d.kind === 'missing').length;
  const mood = partyMood(w, party);
  const stars = starsFor(mood, missing);
  // At most two moments, and not two of the same kind.
  const chosen: DiaryEntry[] = [];
  for (const d of moments) {
    if (chosen.length === 2) break;
    if (!chosen.some((c) => c.kind === d.kind)) chosen.push(d);
  }
  const parts = [sp.opener];
  if (chosen.length === 0) parts.push(pick(w, stars >= 3 ? PRAISE : GLOOM));
  else parts.push(...chosen.map((d) => frame(w, d)));
  if (chosen.some((d) => d.kind === 'witness')) parts.push(DRAMA_TAKE[lead.species] ?? '');
  if (party.members.length > 2) parts.push(`(${party.members.length - 1} of us came along, so it was busy.)`);
  const fan = party.members.map((id) => w.guests[id].fan).find((f) => f !== null);
  if (fan !== undefined && fan !== null && stars >= 3) parts.push(`Shout-out to ${w.robots[fan].name}!`);
  parts.push(sp.signoff);
  const first = chosen[0]?.kind;
  const title = first && TITLES[first] ? pick(w, TITLES[first]!) : stars >= 4 ? 'Lovely Little Inn' : stars >= 3 ? 'Not Bad At All' : 'Room for Improvement';
  return {
    tick: w.tick,
    guest: lead.name,
    species: lead.species,
    room: w.rooms[party.room].number,
    party: party.id,
    stars,
    title,
    text: parts.join(' '),
    highlights: chosen.map((d) => d.kind),
    reply: managerReply(stars, chosen.map((d) => d.kind)),
  };
}

/** A one-line summary of how a party feels right now, for the panels. */
export function partyFeeling(w: World, party: Party): string {
  const moods = party.members.map((id) => w.guests[id]).filter((g) => g.state !== 'gone').map((g) => g.mood);
  if (moods.length === 0) return 'checked out';
  return moodWord(Math.floor(moods.reduce((a, b) => a + b, 0) / moods.length));
}
