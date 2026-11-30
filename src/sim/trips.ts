// Why a party came, and what the weather is doing. Both shape what guests feel like doing:
// a spa break means baths (and towels), a business trip means phone calls and short patience,
// a birthday means a cake that must arrive on time. Rain sends everyone to the cafe; snow makes
// penguins very happy.

import { clockOf } from './hotel';
import { roll as rollStream } from './rng';
import type { Party, World } from './types';

const roll = (w: World, n: number) => rollStream(w, 'guestRng', n);

export interface Purpose {
  id: string;
  label: string;
  /** Extra appeal for activities that suit the trip. */
  likes: Record<string, number>;
  /** Grievance multiplier in percent: business travellers are less patient. */
  patience: number;
  /** Stay length range in ticks (min, extra). */
  stay: [number, number];
  /** Who books this kind of trip. */
  minSize: number;
  maxSize: number;
}

export const PURPOSES: Record<string, Purpose> = {
  business: { id: 'business', label: 'a business trip', likes: { phone: 300, postcard: 150, read: 100 }, patience: 150, stay: [240, 360], minSize: 1, maxSize: 1 },
  honeymoon: { id: 'honeymoon', label: 'their honeymoon', likes: { chat: 250, piano: 250, gaze: 200 }, patience: 100, stay: [500, 600], minSize: 2, maxSize: 2 },
  family: { id: 'family', label: 'a family holiday', likes: { pillowFort: 200, cafe: 200, tv: 100 }, patience: 110, stay: [400, 600], minSize: 3, maxSize: 4 },
  birthday: { id: 'birthday', label: 'a birthday weekend', likes: { cafe: 150, piano: 150 }, patience: 100, stay: [400, 500], minSize: 1, maxSize: 4 },
  spa: { id: 'spa', label: 'a spa break', likes: { bath: 350, yoga: 250, nap: 150 }, patience: 100, stay: [300, 500], minSize: 1, maxSize: 2 },
  getaway: { id: 'getaway', label: 'a quiet getaway', likes: { read: 200, gaze: 200, nap: 100 }, patience: 90, stay: [300, 700], minSize: 1, maxSize: 2 },
};

/** A purpose that fits the party's size, chosen from the guest stream. */
export function choosePurpose(w: World, size: number): Purpose {
  const fits = Object.values(PURPOSES).filter((p) => size >= p.minSize && size <= p.maxSize);
  return fits[roll(w, fits.length)];
}

/** A birthday party orders a cake for a set time; the time is chosen at booking. */
export function cakeTime(w: World, party: Party): number {
  return party.arrived + 120 + roll(w, Math.max(1, party.checkout - party.arrived - 200));
}

export type Weather = 'sunny' | 'rainy' | 'snowy' | 'windy';
export const WEATHERS: Weather[] = ['sunny', 'rainy', 'snowy', 'windy'];

/** How the weather changes the appeal of each activity. */
export const WEATHER_MOOD: Record<Weather, Record<string, number>> = {
  sunny: { gaze: 150, yoga: 100 },
  rainy: { cafe: 200, chat: 150, read: 150, tv: 100, gaze: -150 },
  snowy: { gaze: 250, cafe: 150, bath: 100 },
  windy: { tv: 150, pillowFort: 150, gaze: -100 },
};

/** Species who love a weather (or loathe it): it shows in their mood. */
export const WEATHER_FANS: Partial<Record<Weather, Record<string, number>>> = {
  rainy: { duck: 8, frog: 8, cat: -6 },
  snowy: { penguin: 12, owl: 4, frog: -6 },
  sunny: { sloth: 4, bunny: 4, penguin: -6 },
  windy: { owl: -4, hedgehog: -4 },
};

/** Each new day brings new weather. Called every tick; changes it at midnight. */
export function updateWeather(w: World) {
  const { hour, minute } = clockOf(w.tick);
  if (w.tick === 0 || (hour === 0 && minute === 0)) w.weather = WEATHERS[roll(w, WEATHERS.length)];
}

/** Combined appeal bonuses from several sources. */
export function mergeBonus(...parts: Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of parts) for (const [k, v] of Object.entries(p)) out[k] = (out[k] ?? 0) + v;
  return out;
}
