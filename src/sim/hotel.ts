// The building: a lobby floor and five guest floors, seen as a cutaway from the side.
// Every floor is a row of cells. Robots and guests stand on whole cells.

import type { JobKind, ThingId } from './types';

export const FLOORS = 6;
export const WIDTH = 30;
export const ROOMS_PER_FLOOR = 5;
/** Where robots get in and out of the service elevator, on every floor. */
export const SHAFT_X = 1;
/** The guest lift. Guests have their own, so they never queue with the robots. */
export const LIFT_X = 29;
/** Ticks the service elevator takes per floor, and the guest lift. */
export const CAR_TICKS = 2;
export const LIFT_TICKS = 2;

/** The service corridor on the lobby floor is one robot wide. */
export const CORRIDOR = { from: 13, to: 18 };

export function isNarrow(floor: number, x: number): boolean {
  return floor === 0 && x >= CORRIDOR.from && x <= CORRIDOR.to;
}

/** Named spots on the lobby floor. */
export const PLACES: Record<string, number> = {
  cartBay: 2,
  laundry: 4,
  closet: 7,
  kitchen: 11,
  cafe: 20,
  desk: 23,
  board: 25,
  door: 28,
};

/** Where each shared thing starts. The elevator is not on the floor plan. */
export const THING_HOME: Record<Exclude<ThingId, 'elevator'>, number> = {
  cart: PLACES.cartBay,
  linen: 6,
  soap: 7,
  mop: 8,
};

export interface JobSpec {
  /** Things that must be carried to do the job. */
  needs: ThingId[];
  /** Where the robot collects something first, if anywhere: a ground-floor place or the room. */
  pickup: string | null;
  /** Where the job is done: the room, or a ground-floor place. */
  dropoff: string;
  work: number;
  label: string;
}

export const JOBS: Record<JobKind, JobSpec> = {
  luggage: { needs: ['cart'], pickup: 'desk', dropoff: 'room', work: 6, label: 'Luggage' },
  towels: { needs: [], pickup: 'closet', dropoff: 'room', work: 4, label: 'Towels' },
  roomService: { needs: [], pickup: 'kitchen', dropoff: 'room', work: 4, label: 'Room service' },
  laundry: { needs: ['cart'], pickup: 'room', dropoff: 'laundry', work: 8, label: 'Laundry' },
  makeBed: { needs: ['linen', 'soap'], pickup: null, dropoff: 'room', work: 10, label: 'Make the bed' },
  scrubBath: { needs: ['soap', 'mop'], pickup: null, dropoff: 'room', work: 10, label: 'Scrub the bath' },
  mopFloor: { needs: ['mop', 'linen'], pickup: null, dropoff: 'room', work: 10, label: 'Mop the floor' },
};

export const CLEANING: JobKind[] = ['makeBed', 'scrubBath', 'mopFloor'];

/** Room index 0-24 to its floor, left edge, door and number (101-505). */
export function roomLayout(index: number): { floor: number; x0: number; door: number; number: number } {
  const floor = 1 + Math.floor(index / ROOMS_PER_FLOOR);
  const i = index % ROOMS_PER_FLOOR;
  const x0 = 3 + i * 5;
  return { floor, x0, door: x0 + 2, number: floor * 100 + i + 1 };
}

/** Spots inside a room, as offsets from its left edge. */
export const ROOM_SPOTS: Record<string, number> = { bed: 0, read: 1, tv: 2, snack: 3, bath: 4 };

/** Game minutes: tick 0 is 14:00 on check-in day. */
export const START_MINUTE = 14 * 60;

export function clockOf(tick: number): { day: number; hour: number; minute: number } {
  const m = START_MINUTE + tick;
  return { day: Math.floor(m / 1440) + 1, hour: Math.floor(m / 60) % 24, minute: m % 60 };
}
