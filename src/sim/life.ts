// A guest's day: needs that run down, things to do that top them up, and a mood that sums it
// all up. Activities are plain data. Choosing one is simple scoring: the more a need has run
// down, the more an activity that fills it appeals, nudged by what the species loves or hates.

import { FULL, NEEDS, SPECIES, TRAITS, type Need, type Species } from './species';

export type Pose = 'stand' | 'walk' | 'sit' | 'lie' | 'stretch' | 'soak';
export type Emote = 'none' | 'zzz' | 'music' | 'heart' | 'splash' | 'yum' | 'sparkle' | 'chat' | 'steam' | 'question';

export interface Activity {
  id: string;
  label: string;
  /** Where it happens: in the guest's own room, or somewhere on the lobby floor. */
  place: 'room' | 'lobby';
  /** Cell offset inside the room (0 bed, 1 armchair, 2 TV, 3 table, 4 tub), or a lobby cell. */
  spot: number;
  /** Minimum ticks, plus up to this many more. */
  ticks: [number, number];
  /** Need gained per tick while doing it. */
  gives: Partial<Record<Need, number>>;
  /** The need it mainly serves, used when choosing. */
  serves: Need;
  pose: Pose;
  /** Something in the room it uses up. */
  uses?: 'towels' | 'minibar';
  when: 'any' | 'awake' | 'asleep';
  who: 'all' | 'kids' | 'grownups';
  /** Picked by scoring. Some activities only happen because something else made them happen. */
  choosable: boolean;
  emote: Emote;
  /** Only between these hours (from, to; may wrap past midnight). */
  hours?: [number, number];
  /** Needs company: only for parties of two or more. */
  group?: boolean;
}

export const ROOM_SPOT = { bed: 0, chair: 1, tv: 2, table: 3, tub: 4 };
export const LOBBY_SPOT = { cafe: 19, chat: 20, piano: 21 };

const act = (a: Partial<Activity> & Pick<Activity, 'id' | 'label' | 'spot' | 'serves' | 'gives'>): Activity => ({
  place: 'room',
  ticks: [20, 20],
  pose: 'sit',
  when: 'awake',
  who: 'all',
  choosable: true,
  emote: 'none',
  ...a,
});

export const ACTIVITIES: Record<string, Activity> = {
  sleep: act({ id: 'sleep', label: 'sleeping', spot: ROOM_SPOT.bed, serves: 'energy', gives: { energy: 6 }, pose: 'lie', ticks: [60, 0], when: 'asleep', emote: 'zzz' }),
  nap: act({ id: 'nap', label: 'napping', spot: ROOM_SPOT.bed, serves: 'energy', gives: { energy: 5 }, pose: 'lie', ticks: [20, 25], emote: 'zzz' }),
  tv: act({ id: 'tv', label: 'watching TV', spot: ROOM_SPOT.tv, serves: 'fun', gives: { fun: 5 }, ticks: [30, 40] }),
  read: act({ id: 'read', label: 'reading', spot: ROOM_SPOT.chair, serves: 'fun', gives: { fun: 3, energy: 1 }, ticks: [30, 30] }),
  bath: act({ id: 'bath', label: 'taking a bubble bath', spot: ROOM_SPOT.tub, serves: 'hygiene', gives: { hygiene: 14, fun: 1 }, pose: 'soak', ticks: [20, 15], uses: 'towels', emote: 'splash' }),
  snack: act({ id: 'snack', label: 'raiding the minibar', spot: ROOM_SPOT.table, serves: 'hunger', gives: { hunger: 18 }, ticks: [10, 8], uses: 'minibar', emote: 'yum' }),
  eat: act({ id: 'eat', label: 'eating room service', spot: ROOM_SPOT.table, serves: 'hunger', gives: { hunger: 30, fun: 2 }, ticks: [15, 10], choosable: false, emote: 'yum' }),
  unpack: act({ id: 'unpack', label: 'unpacking', spot: ROOM_SPOT.bed, serves: 'fun', gives: { fun: 2 }, pose: 'stand', ticks: [10, 6], choosable: false, emote: 'sparkle' }),
  yoga: act({ id: 'yoga', label: 'doing yoga', spot: ROOM_SPOT.tv, serves: 'energy', gives: { energy: 2, fun: 3 }, pose: 'stretch', ticks: [20, 20], who: 'grownups' }),
  phone: act({ id: 'phone', label: 'calling home', spot: ROOM_SPOT.chair, serves: 'social', gives: { social: 7 }, pose: 'stand', ticks: [10, 20], who: 'grownups', emote: 'chat' }),
  gaze: act({ id: 'gaze', label: 'gazing out the window', spot: ROOM_SPOT.tv, serves: 'fun', gives: { fun: 3, energy: 1 }, pose: 'stand', ticks: [10, 20], emote: 'sparkle' }),
  pillowFort: act({ id: 'pillowFort', label: 'building a pillow fort', spot: ROOM_SPOT.bed, serves: 'fun', gives: { fun: 9 }, ticks: [20, 30], who: 'kids', emote: 'heart' }),
  guitar: act({ id: 'guitar', label: 'strumming a ukulele', spot: ROOM_SPOT.chair, serves: 'fun', gives: { fun: 5, social: 1 }, ticks: [20, 20], who: 'grownups', emote: 'music' }),
  postcard: act({ id: 'postcard', label: 'writing postcards', spot: ROOM_SPOT.table, serves: 'social', gives: { social: 5 }, ticks: [15, 15] }),
  visit: act({ id: 'visit', label: 'visiting a friend', spot: 3, serves: 'social', gives: { social: 10, fun: 3 }, pose: 'stand', ticks: [25, 20], choosable: false, emote: 'chat' }),
  complain: act({ id: 'complain', label: 'complaining at the front desk', place: 'lobby', spot: 24, serves: 'fun', gives: {}, pose: 'stand', ticks: [10, 6], choosable: false, emote: 'steam' }),
  stargaze: act({ id: 'stargaze', label: 'stargazing', spot: ROOM_SPOT.tv, serves: 'fun', gives: { fun: 6 }, pose: 'stand', ticks: [20, 20], hours: [21, 5], emote: 'sparkle' }),
  boardGame: act({ id: 'boardGame', label: 'playing a board game', spot: ROOM_SPOT.table, serves: 'social', gives: { social: 6, fun: 4 }, ticks: [25, 25], group: true, emote: 'chat' }),
  dance: act({ id: 'dance', label: 'dancing like nobody is watching', spot: ROOM_SPOT.tv, serves: 'fun', gives: { fun: 8, energy: -1 }, pose: 'stretch', ticks: [10, 15], who: 'grownups', emote: 'music' }),
  puzzle: act({ id: 'puzzle', label: 'doing a jigsaw puzzle', spot: ROOM_SPOT.chair, serves: 'fun', gives: { fun: 3, social: 1 }, ticks: [30, 30], emote: 'question' }),
  tag: act({ id: 'tag', label: 'playing tag in the hallway', spot: ROOM_SPOT.tv, serves: 'fun', gives: { fun: 10, energy: -1 }, pose: 'walk', ticks: [15, 15], who: 'kids', choosable: false, emote: 'heart' }),
  karaoke: act({ id: 'karaoke', label: 'singing karaoke by the piano', place: 'lobby', spot: LOBBY_SPOT.piano, serves: 'fun', gives: { fun: 8, social: 3 }, ticks: [15, 15], who: 'grownups', hours: [18, 23], emote: 'music' }),
  search: act({ id: 'search', label: 'searching for a lost child', spot: ROOM_SPOT.tv, serves: 'fun', gives: {}, pose: 'walk', ticks: [10, 0], choosable: false, emote: 'question' }),
  pack: act({ id: 'pack', label: 'packing their suitcase', spot: ROOM_SPOT.bed, serves: 'fun', gives: {}, pose: 'stand', ticks: [12, 6], choosable: false, emote: 'question' }),
  shop: act({ id: 'shop', label: 'browsing the gift shop', place: 'lobby', spot: 22, serves: 'fun', gives: { fun: 5 }, pose: 'stand', ticks: [10, 15], emote: 'sparkle' }),
  pace: act({ id: 'pace', label: 'pacing and grumbling', spot: ROOM_SPOT.tv, serves: 'fun', gives: {}, pose: 'walk', ticks: [10, 10], choosable: false, emote: 'steam' }),
  cafe: act({ id: 'cafe', label: 'having cocoa in the cafe', place: 'lobby', spot: LOBBY_SPOT.cafe, serves: 'hunger', gives: { hunger: 6, social: 4 }, ticks: [30, 30], emote: 'steam' }),
  chat: act({ id: 'chat', label: 'chatting in the cafe', place: 'lobby', spot: LOBBY_SPOT.chat, serves: 'social', gives: { social: 9, fun: 1 }, ticks: [25, 25], emote: 'chat' }),
  piano: act({ id: 'piano', label: 'playing the lobby piano', place: 'lobby', spot: LOBBY_SPOT.piano, serves: 'fun', gives: { fun: 7, social: 2 }, ticks: [20, 20], who: 'grownups', emote: 'music' }),
};

/** What a guest needs to know to judge an activity. */
export interface Chooser {
  species: string;
  trait: string;
  kid: boolean;
  /** Someone else in the party to do things with. */
  company?: boolean;
  needs: Record<Need, number>;
}

/** Whether an hour falls in a range that may wrap past midnight. */
export function inHours([from, to]: [number, number], hour: number): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** Whether a species is asleep at this hour. */
export function sleepyHour(sp: Species, hour: number): boolean {
  return sp.nocturnal ? hour >= 8 && hour < 16 : hour >= 22 || hour < 7;
}

/** How much the guest wants to do this right now. Null means it can't. */
export function appeal(a: Activity, g: Chooser, hour: number, bonus: Record<string, number> = {}): number | null {
  const sp = SPECIES[g.species];
  if (!a.choosable) return null;
  if (a.who === 'kids' && !g.kid) return null;
  if (a.who === 'grownups' && g.kid) return null;
  const asleep = sleepyHour(sp, hour);
  if (a.when === 'asleep' && !asleep) return null;
  if (a.when === 'awake' && asleep) return null;
  if (a.place === 'lobby' && (hour < 8 || hour >= 23) && !(a.hours && inHours(a.hours, hour))) return null;
  if (a.hours && !inHours(a.hours, hour)) return null;
  if (a.group && !g.company) return null;
  let score = FULL - g.needs[a.serves];
  // Everything an activity tops up counts a little, not just its main need.
  for (const n of NEEDS) if (n !== a.serves && a.gives[n]) score += ((FULL - g.needs[n]) * (a.gives[n] ?? 0)) / 20;
  if (sp.likes.includes(a.id)) score += 250;
  if (sp.dislikes.includes(a.id)) score -= 400;
  if (TRAITS[g.trait]?.likes.includes(a.id)) score += 150;
  score += bonus[a.id] ?? 0;
  return Math.floor(score);
}

/** Choosable activities in order of appeal, best first. `jitter` adds a little variety. */
export function rankActivities(g: Chooser, hour: number, jitter: (n: number) => number, bonus: Record<string, number> = {}): { activity: Activity; score: number }[] {
  const out: { activity: Activity; score: number }[] = [];
  for (const a of Object.values(ACTIVITIES)) {
    const s = appeal(a, g, hour, bonus);
    if (s !== null) out.push({ activity: a, score: s + jitter(120) });
  }
  return out.sort((p, q) => q.score - p.score || (p.activity.id < q.activity.id ? -1 : 1));
}

/**
 * One tick of life: the activity tops some needs up, and needs run down at the species' pace.
 * Needs run down every other tick while awake, and only every sixth while lying down asleep:
 * nobody gets bored or grubby in their sleep.
 */
export function liveTick(needs: Record<Need, number>, species: string, activity: Activity | null, tick: number, trait = '') {
  const sp = SPECIES[species];
  const extra = TRAITS[trait]?.drain ?? {};
  const resting = activity?.pose === 'lie';
  const drains = tick % (resting ? 6 : 2) === 0;
  for (const n of NEEDS) {
    const gain = activity?.gives[n] ?? 0;
    const loss = drains && !(resting && n === 'energy') ? sp.decay[n] + (extra[n] ?? 0) : 0;
    needs[n] = Math.max(0, Math.min(FULL, needs[n] - loss + gain));
  }
}

export type MoodWord = 'delighted' | 'happy' | 'okay' | 'grumpy' | 'furious';

/**
 * Mood from 0 to 100: how full the needs are on average, dragged down by the lowest one, minus
 * a grievance for every request still waiting, plus a boost from recent fun surprises.
 */
export function moodOf(needs: Record<Need, number>, grievance: number, boost: number): number {
  const parts = moodParts(needs, grievance, boost);
  return Math.max(0, Math.min(100, parts.average + parts.lowest - parts.grievance + parts.boost));
}

/** The pieces a mood is made of, so the panel can explain the number. */
export function moodParts(needs: Record<Need, number>, grievance: number, boost: number) {
  let sum = 0;
  let low = FULL;
  for (const n of NEEDS) {
    sum += needs[n];
    low = Math.min(low, needs[n]);
  }
  const both = Math.floor(((sum / NEEDS.length) * 8 + low * 4) / 100);
  const average = Math.floor(((sum / NEEDS.length) * 8) / 100);
  return { average, lowest: both - average, grievance, boost };
}

export function moodWord(mood: number): MoodWord {
  if (mood >= 80) return 'delighted';
  if (mood >= 60) return 'happy';
  if (mood >= 40) return 'okay';
  if (mood >= 20) return 'grumpy';
  return 'furious';
}

/** Grievance for one waiting request: grows with the wait, capped so one late towel isn't the end of the world. */
export function grievanceFor(waited: number): number {
  return Math.min(30, Math.floor(waited / 6));
}

/** Needs for a guest arriving fresh from the road: a bit hungry and tired, otherwise fine. */
export function arrivalNeeds(roll: (n: number) => number): Record<Need, number> {
  return {
    hunger: 550 + roll(300),
    energy: 500 + roll(300),
    hygiene: 600 + roll(300),
    fun: 600 + roll(300),
    social: 600 + roll(300),
  };
}
