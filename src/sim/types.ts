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
  guest: number | null;
  state: 'ready' | 'occupied' | 'dirty';
  dirtySince: number;
}

export type GuestState = 'arriving' | 'checkin' | 'toRoom' | 'inRoom' | 'cafe' | 'leaving' | 'gone';

export interface Guest {
  id: number;
  name: string;
  species: string;
  room: number;
  floor: number;
  x: number;
  dir: number;
  state: GuestState;
  activity: string;
  until: number;
  checkout: number;
  /** Ticks left riding the guest lift to the next floor. */
  lift: number;
  jobs: number[];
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
  stars: number;
  text: string;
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
  /** Arrivals per 1000 ticks-chances, and percent chances a guest asks for things. */
  rates: { arrive: number; towels: number; roomService: number };
  startGuests: number;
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
  reviews: Review[];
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
