// The inn's daily programme. During an event its activities appeal more, so guests drift
// toward the cafe at cocoa hour and the piano in the evening. Events are plain data.

import { clockOf } from './hotel';

export interface HotelEvent {
  id: string;
  name: string;
  /** Hour it starts and the hour it ends (exclusive). */
  from: number;
  to: number;
  /** Extra appeal for activities during the event. */
  bonus: Record<string, number>;
  /** Shown on the lobby sign. */
  sign: string;
  /** Written in the diary of guests who join in. */
  memory: string;
}

export const EVENTS: HotelEvent[] = [
  {
    id: 'breakfast',
    name: 'Breakfast Buffet',
    from: 7,
    to: 8,
    bonus: { cafe: 400, snack: 100 },
    sign: 'Breakfast Buffet in the cafe! Pancakes shaped like robots!',
    memory: 'Ate four robot-shaped pancakes at the Breakfast Buffet.',
  },
  {
    id: 'yoga',
    name: 'Morning Stretch',
    from: 8,
    to: 9,
    bonus: { yoga: 350, gaze: 100 },
    sign: 'Morning Stretch, in your room! Reach for the ceiling!',
    memory: 'Did the Morning Stretch. Bent in ways nobody should bend.',
  },
  {
    id: 'cocoa',
    name: 'Cocoa Hour',
    from: 16,
    to: 17,
    bonus: { cafe: 350, chat: 250 },
    sign: 'Cocoa Hour in the cafe! Marshmallows while they last!',
    memory: 'Went to Cocoa Hour. Too many marshmallows. No regrets.',
  },
  {
    id: 'piano',
    name: 'Piano Night',
    from: 19,
    to: 20,
    bonus: { piano: 400, chat: 200, guitar: 150 },
    sign: 'Piano Night! Bring your loudest song!',
    memory: 'Played at Piano Night. The robots clapped (beeped).',
  },
  {
    id: 'movie',
    name: 'Movie Night',
    from: 21,
    to: 22,
    bonus: { tv: 350, puzzle: 100 },
    sign: 'Movie Night on every TV: "The Elevator That Could"!',
    memory: 'Watched "The Elevator That Could" on Movie Night. Cried a little.',
  },
  {
    id: 'pillows',
    name: 'Pillow Fort Hour',
    from: 20,
    to: 21,
    bonus: { pillowFort: 500 },
    sign: 'Pillow Fort Hour for little guests! Build it big!',
    memory: 'Built the biggest pillow fort on the floor.',
  },
];

export function eventAt(tick: number): HotelEvent | null {
  const { hour } = clockOf(tick);
  return EVENTS.find((e) => hour >= e.from && hour < e.to) ?? null;
}

/** Appeal bonuses in force right now. */
export function eventBonus(tick: number): Record<string, number> {
  return eventAt(tick)?.bonus ?? {};
}

/** The next event to start, for the lobby sign when nothing is on. */
export function nextEvent(tick: number): HotelEvent {
  const { hour } = clockOf(tick);
  return EVENTS.find((e) => e.from > hour) ?? EVENTS[0];
}
