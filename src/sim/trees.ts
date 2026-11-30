// The robots' behavior trees, as plain JSON. Each one does its job, and each one hides a
// classic concurrency mistake. Nothing here is fixed on purpose: the scenarios show the problem.

import type { NodeDef } from './types';

const n = (kind: string, args: Record<string, unknown> = {}): NodeDef => ({ kind, ...args });
const seq = (label: string, ...children: NodeDef[]): NodeDef => ({ kind: 'Sequence', label, children });
const forever = (child: NodeDef): NodeDef => ({ kind: 'Repeat', child });
/** Try the work; if there is none, idle for a moment. */
const workOrIdle = (work: NodeDef): NodeDef => forever({ kind: 'Selector', label: 'Work, or take a breather', children: [work, n('Wait', { ticks: 2 })] });

const walk = (to: string) => n('WalkTo', { to });
const waitFor = (thing: string) => n('WaitFor', { thing });
const letGo = (thing: string) => n('LetGo', { thing });
const ride = (floor: string) => n('RideTo', { floor });
const takeJob = (job: string) => [n('ReadBoard', { job }), n('TakeJob')];

/** Ride up, let the elevator go, do the job, ride back down. Polite with the elevator. */
const upDoDown = (): NodeDef[] => [
  walk('elevator'),
  waitFor('elevator'),
  ride('room'),
  letGo('elevator'),
  walk('dropoff'),
  n('DoJob'),
  walk('elevator'),
  waitFor('elevator'),
  ride('ground'),
  letGo('elevator'),
];

export const TREES: Record<string, NodeDef> = {
  // Takes the cart first, then the elevator, and keeps the elevator for the trip back down.
  bellhop: workOrIdle(
    seq(
      "Carry a guest's bags",
      ...takeJob('luggage'),
      waitFor('cart'),
      walk('cart'),
      walk('pickup'),
      n('PickUp'),
      walk('elevator'),
      waitFor('elevator'),
      ride('room'),
      walk('dropoff'),
      n('DoJob'),
      walk('elevator'),
      ride('ground'),
      letGo('elevator'),
      walk('cartBay'),
      letGo('cart'),
    ),
  ),

  // Calls the elevator first "so it's ready", then goes looking for the cart.
  launderbot: workOrIdle(
    seq(
      'Fetch a load of laundry',
      ...takeJob('laundry'),
      walk('elevator'),
      waitFor('elevator'),
      waitFor('cart'),
      walk('cart'),
      walk('elevator'),
      ride('room'),
      walk('pickup'),
      n('PickUp'),
      walk('elevator'),
      ride('ground'),
      letGo('elevator'),
      walk('dropoff'),
      n('DoJob'),
      letGo('cart'),
    ),
  ),

  // Reads the board, then signs up a moment later without looking again.
  towelBot: workOrIdle(seq('Bring fresh towels', ...takeJob('towels'), walk('pickup'), n('PickUp'), ...upDoDown())),

  roomServiceBot: workOrIdle(seq('Deliver room service', ...takeJob('roomService'), walk('pickup'), n('PickUp'), ...upDoDown())),

  // VIPs keep the elevator for the whole trip, so it's waiting for them on the way back.
  vipRunner: workOrIdle(
    seq(
      'Deliver room service, VIP style',
      ...takeJob('roomService'),
      walk('pickup'),
      n('PickUp'),
      walk('elevator'),
      waitFor('elevator'),
      ride('room'),
      walk('dropoff'),
      n('DoJob'),
      walk('elevator'),
      ride('ground'),
      letGo('elevator'),
    ),
  ),

  // The supply closet philosophers: each takes its first supply, then waits for its second.
  bedMaker: cleaner('makeBed', 'Make a bed', 'linen', 'soap'),
  bathScrubber: cleaner('scrubBath', 'Scrub a bath', 'soap', 'mop'),
  floorMopper: cleaner('mopFloor', 'Mop a floor', 'mop', 'linen'),

  // Two runners shuttle through the one-robot corridor. Both back off politely, the same way.
  pastryRunner: forever(
    seq(
      'Shuttle pastries to the cafe',
      walk('kitchen'),
      n('Say', { text: 'Fresh croissants!' }),
      n('Wait', { ticks: 3 }),
      n('WalkTo', { to: 'cafe', ifBlocked: 'backUp' }),
      n('Say', { text: 'Pastries are here!' }),
      n('Wait', { ticks: 3 }),
    ),
  ),
  mugRunner: forever(
    seq(
      'Shuttle dirty mugs to the kitchen',
      walk('cafe'),
      n('Say', { text: 'Mugs, mugs, mugs!' }),
      n('Wait', { ticks: 3 }),
      n('WalkTo', { to: 'kitchen', ifBlocked: 'backUp' }),
      n('Say', { text: 'Dishes are here!' }),
      n('Wait', { ticks: 3 }),
    ),
  ),
};

function cleaner(job: string, label: string, first: string, second: string): NodeDef {
  return workOrIdle(
    seq(label, ...takeJob(job), waitFor(first), walk(first), waitFor(second), walk(second), ...upDoDown(), walk('closet'), letGo(second), letGo(first)),
  );
}
