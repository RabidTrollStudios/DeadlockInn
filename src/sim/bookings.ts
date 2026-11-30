// The booking calendar. Each day's arrivals are planned at the start of the day from the guest
// stream, so the inn knows who is coming and when, and so does the student: a rush of arrivals
// means a rush of luggage for the bellhops. Some levels also book a group that arrives together.

import { clockOf } from './hotel';
import { roll as rollStream } from './rng';
import type { World } from './types';

const roll = (w: World, n: number) => rollStream(w, 'guestRng', n);

export interface Booking {
  tick: number;
  /** The group this party travels with, if any. */
  group: string | null;
  /** Arrived, or turned away because the inn was full. */
  status: 'expected' | 'arrived' | 'turnedAway';
}

export interface GroupBooking {
  name: string;
  /** Hour of the first day the bus pulls up. */
  hour: number;
  parties: number;
}

/** Plans the arrivals for the day starting now (the calendar runs 14:00 to 14:00). */
export function planDay(w: World) {
  const start = w.tick;
  for (let t = start; t < start + 1440; t++) if (roll(w, 1000) < w.scenario.arrive) w.bookings.push({ tick: t, group: null, status: 'expected' });
  const group = w.scenario.group;
  if (group && start === 0) {
    const at = (group.hour - 14 + 24) % 24;
    for (let i = 0; i < group.parties; i++) w.bookings.push({ tick: at * 60 + i * 2, group: group.name, status: 'expected' });
  }
  w.bookings.sort((a, b) => a.tick - b.tick);
}

/** Bookings due this tick. Plans a new day whenever the clock reaches 14:00. */
export function dueNow(w: World): Booking[] {
  const { hour, minute } = clockOf(w.tick);
  if (w.tick > 0 && hour === 14 && minute === 0) planDay(w);
  return w.bookings.filter((b) => b.tick === w.tick && b.status === 'expected');
}

/** The next few expected arrivals, for the panel. */
export function upcoming(w: World, count: number): Booking[] {
  return w.bookings.filter((b) => b.status === 'expected' && b.tick >= w.tick).slice(0, count);
}
