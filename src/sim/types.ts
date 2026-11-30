// Shared shapes for the simulation. Everything here is plain data, so a world can be hashed,
// copied and inspected without any browser code.

export type Status = 'success' | 'failure' | 'running';

/** Things in the hotel that only one robot can have at a time. Each one is a lock. */
export type ThingId = 'elevator' | 'cart' | 'linen' | 'soap' | 'mop';
export const THINGS: ThingId[] = ['elevator', 'cart', 'linen', 'soap', 'mop'];

export type JobKind = 'luggage' | 'towels' | 'roomService' | 'laundry' | 'makeBed' | 'scrubBath' | 'mopFloor';

/** A behavior tree node as written in JSON. Leaf arguments sit beside `kind`. */
export interface NodeDef {
  kind: string;
  label?: string;
  children?: NodeDef[];
  child?: NodeDef;
  [arg: string]: unknown;
}

/** A node after loading: numbered in depth-first order so runtime memory can be keyed by id. */
export interface TreeNode {
  id: number;
  kind: string;
  def: NodeDef;
  children: TreeNode[];
}

export type Mood = 'happy' | 'idle' | 'waiting' | 'worried' | 'angry' | 'dizzy' | 'sad' | 'proud';

/** What a robot is stuck behind: a thing it asked for, or a corridor cell someone stands in. */
export type WaitTarget = { thing: ThingId } | { cell: number };

export interface Robot {
  id: number;
  name: string;
  role: string;
  priority: number;
  floor: number;
  x: number;
  /** -1 facing left, 1 facing right. */
  dir: number;
  tree: TreeNode;
  /** Per-node runtime memory (sequence positions, timers, back-off counters). */
  mem: Record<number, Record<string, number>>;
  /** Status each node returned the last time it ran, and on which tick. */
  lastStatus: Record<number, Status>;
  lastTick: Record<number, number>;
  /** The leaf that is running right now, or -1. */
  active: number;
  holding: ThingId[];
  waitingOn: WaitTarget | null;
  waitSince: number;
  /** The thing's grant count when this wait began (starvation needs others to be served). */
  seenGrants: number;
  job: number | null;
  spotted: number | null;
  cargo: number | null;
  riding: boolean;
  moveTo: number | null;
  say: { text: string; until: number } | null;
  mood: Mood;
  proudUntil: number;
  /** Last tick the robot got somewhere: reached a place, got a thing, or finished a job. */
  progressTick: number;
  /** Ticks on which the robot moved, newest last (for the livelock detector). */
  moves: number[];
  jobsDone: number;
  /** Thank-you notes from guests. */
  notes: string[];
}

export interface Thing {
  id: ThingId;
  holder: number | null;
  floor: number;
  x: number;
  carriedBy: number | null;
  /** How many times it has been handed out. */
  grants: number;
}

export interface Car {
  floor: number;
  /** Ticks spent moving toward the next floor. */
  timer: number;
  dir: number;
}

export interface Job {
  id: number;
  kind: JobKind;
  room: number;
  /** The guest who asked, if a guest asked. */
  guest: number | null;
  posted: number;
  claimedBy: number | null;
  /** How many robots have taken it. More than one is a race. */
  claims: number;
  done: boolean;
  doneTick: number;
  doneBy: number[];
}

export interface Room {
  index: number;
  number: number;
  floor: number;
  x0: number;
  door: number;
  /** The party staying here, if any. */
  party: number | null;
  state: 'ready' | 'occupied' | 'dirty';
  dirtySince: number;
  /** Fresh towels left, and snacks left in the minibar. */
  towels: number;
  minibar: number;
}

/** A booking: one guest, a couple, or a family, sharing one room. */
export interface Party {
  id: number;
  room: number;
  members: number[];
  arrived: number;
  checkout: number;
  /** Their bags have reached the room, and they have unpacked. */
  bags: boolean;
  unpacked: boolean;
  /** Tick check-in finished, or -1 while still in the lobby. */
  checkedIn: number;
  /** Why they came (see PURPOSES). */
  purpose: string;
  /** Birthday parties order a cake for this tick (-1 if none), and the job it became. */
  cakeAt: number;
  cakeJob: number | null;
  /** Someone has already been down to the desk to complain. */
  complained: boolean;
  /** Gave up in the check-in line and left without staying. */
  walkedOut: boolean;
  /** The group they travel with, if any. */
  group: string | null;
  /** Asked for at the desk: a later checkout, or a room high up or low down. */
  special: string | null;
}

export type DiaryKind =
  | 'checkin'
  | 'queue'
  | 'waited'
  | 'served'
  | 'double'
  | 'missing'
  | 'witness'
  | 'chat'
  | 'meal'
  | 'unpack'
  | 'treat'
  | 'restless'
  | 'complaint'
  | 'visit'
  | 'birthday';

/** Something a guest will remember. Weight decides what makes it into the review. */
export interface DiaryEntry {
  tick: number;
  kind: DiaryKind;
  text: string;
  weight: number;
}

export type GuestState = 'arriving' | 'queue' | 'checkin' | 'toRoom' | 'inRoom' | 'outing' | 'leaving' | 'gone';

export interface Guest {
  id: number;
  name: string;
  species: string;
  /** Personality on top of the species (see TRAITS). */
  trait: string;
  party: number;
  kid: boolean;
  floor: number;
  x: number;
  dir: number;
  state: GuestState;
  activity: string;
  /** Tick the current activity ends (it starts once the guest reaches its spot). */
  until: number;
  /** Arrived at the activity's spot and doing it. */
  busy: boolean;
  /** Ticks into the current step on the guest lift, or since the last step for slow walkers. */
  lift: number;
  pace: number;
  needs: Record<'hunger' | 'energy' | 'hygiene' | 'fun' | 'social', number>;
  mood: number;
  moodSum: number;
  moodTicks: number;
  /** Extra mood from recent surprises; fades over time. */
  boost: number;
  /** Room service arrived and is waiting to be eaten. */
  meal: boolean;
  say: { text: string; until: number } | null;
  diary: DiaryEntry[];
  /** Keys of things already noticed, so each is remembered once. */
  seen: string[];
  /** The robot who served this guest best, if one stood out. */
  fan: number | null;
  /** Guests met at the inn, and the one being visited right now. */
  friends: number[];
  visiting: number | null;
  /** Needs every half hour (hunger, energy, hygiene, fun, social), for the guest's chart. */
  needsLog: number[][];
  /** What they did today and when, newest last. */
  history: { tick: number; activity: string }[];
  hometown: string;
  hobby: string;
  /** A kid who wandered off to another floor, and the parent out looking for them. */
  lost: boolean;
  searching: number | null;
}

export interface Incident {
  tick: number;
  kind: 'deadlock' | 'livelock' | 'starvation' | 'double';
  robots: number[];
  things: string[];
  text: string;
}

export interface Review {
  tick: number;
  guest: string;
  species: string;
  room: number;
  party: number;
  stars: number;
  title: string;
  text: string;
  /** The diary moments the review mentions. */
  highlights: DiaryKind[];
  /** What the inn's manager wrote back. */
  reply: string;
}

export interface RobotSpec {
  name: string;
  role: string;
  tree: string;
  priority?: number;
  floor: number;
  x: number;
}

export interface ScenarioDef {
  id: string;
  name: string;
  hazard: string;
  blurb: string;
  ticks: number;
  seed: number;
  jobs: JobKind[];
  /** Chance per tick (out of 1000) that a new party walks in, when a room is free. */
  arrive: number;
  /** What each room starts with and gets back when restocked: fresh towels and minibar snacks. */
  stock: { towels: number; minibar: number };
  /** Parties already staying when the level starts. */
  startParties: number;
  /** A group that arrives together on the first day, if any. */
  group?: { name: string; hour: number; parties: number };
  robots: RobotSpec[];
}

export interface World {
  scenario: ScenarioDef;
  seed: number;
  tick: number;
  /** Random stream for the scheduler (turn order and ties). */
  sched: number;
  /** Random stream for guests (arrivals, activities, reviews). */
  guestRng: number;
  robots: Robot[];
  things: Record<ThingId, Thing>;
  car: Car;
  jobs: Job[];
  rooms: Room[];
  guests: Guest[];
  parties: Party[];
  /** Parties waiting at the front desk, first in line first. */
  deskQueue: number[];
  deskBusyUntil: number;
  reviews: Review[];
  /** Average guest mood every half hour, for the mood chart. */
  moodLog: number[];
  /** Today's weather (see WEATHERS). */
  weather: string;
  /** The booking calendar (see bookings.ts). */
  bookings: { tick: number; group: string | null; status: 'expected' | 'arrived' | 'turnedAway' }[];
  incidents: Incident[];
  /** Robot ids in the order they took their turn this tick. */
  turnOrder: number[];
  /** Narrow corridor cells occupied at the start of this tick, and cells claimed during it. */
  occ: Record<number, number>;
  claims: Record<number, number>;
  /** Cycles in the wait-for graph right now (robot ids). */
  cycles: number[][];
  livelocked: number[];
  starving: number[];
  seen: Record<string, boolean>;
}
