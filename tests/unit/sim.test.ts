import { describe, expect, it } from 'vitest';
import { loadTree } from '../../src/sim/bt';
import { findCycles } from '../../src/sim/detect';
import { CORRIDOR, FLOORS, isNarrow, roomLayout, SHAFT_X } from '../../src/sim/hotel';
import { scenarioById, SCENARIOS } from '../../src/sim/scenarios';
import type { NodeDef, ScenarioDef, World } from '../../src/sim/types';
import { createWorld, hashWorld, runTo, step, summary } from '../../src/sim/world';

/** A level with a custom crew and the given trees, for focused tests. */
function level(base: string, robots: ScenarioDef['robots'], extra: Partial<ScenarioDef> = {}): ScenarioDef {
  return { ...scenarioById(base), robots, ...extra };
}

function runUntil(w: World, done: (w: World) => boolean, max = 3000) {
  while (!done(w) && w.tick < max) step(w);
}

const hashes = (id: string, seed: number, ticks: number) => {
  const w = createWorld(id, seed);
  const out: string[] = [];
  while (w.tick < ticks) {
    step(w);
    if (w.tick % 50 === 0) out.push(hashWorld(w));
  }
  return out;
};

describe('hotel layout', () => {
  it('has 25 rooms on five guest floors above the lobby', () => {
    const w = createWorld('standoff');
    expect(FLOORS).toBe(6);
    expect(w.rooms).toHaveLength(25);
    expect(w.rooms.map((r) => r.number).slice(0, 6)).toEqual([101, 102, 103, 104, 105, 201]);
    expect(roomLayout(24)).toMatchObject({ floor: 5, number: 505 });
  });

  it('only the service corridor is one robot wide', () => {
    expect(isNarrow(0, CORRIDOR.from)).toBe(true);
    expect(isNarrow(0, CORRIDOR.from - 1)).toBe(false);
    expect(isNarrow(1, CORRIDOR.from)).toBe(false);
  });
});

describe('determinism', () => {
  it('the same level and seed play out identically, tick for tick', () => {
    for (const sc of SCENARIOS) expect(hashes(sc.id, 7, 600), sc.id).toEqual(hashes(sc.id, 7, 600));
  });

  it('a different seed plays out differently', () => {
    expect(hashes('standoff', 1, 400)).not.toEqual(hashes('standoff', 2, 400));
  });

  it('replaying to a tick lands on the same moment as playing through', () => {
    const a = createWorld('grand-opening', 4);
    runTo(a, 700);
    const b = createWorld('grand-opening', 4);
    for (let i = 0; i < 700; i++) step(b);
    expect(hashWorld(a)).toBe(hashWorld(b));
  });
});

describe('The Standoff (deadlock)', () => {
  it('Bolt and Sudsy end up waiting on each other, at the same tick every time', () => {
    const first = () => {
      const w = createWorld('standoff', 1);
      runUntil(w, (x) => x.incidents.length > 0);
      return w;
    };
    const w = first();
    const inc = w.incidents[0];
    expect(inc.kind).toBe('deadlock');
    expect(inc.robots.map((id) => w.robots[id].name).sort()).toEqual(['Bolt', 'Sudsy']);
    expect(inc.things.sort()).toEqual(['cart', 'elevator']);
    expect(inc.tick).toBe(first().incidents[0].tick);
  });

  it('when it happens depends on the seed', () => {
    const ticks = [1, 2, 3, 4, 5].map((seed) => {
      const w = createWorld('standoff', seed);
      runUntil(w, (x) => x.incidents.length > 0);
      return w.incidents[0]?.tick ?? -1;
    });
    expect(new Set(ticks).size).toBeGreaterThan(1);
  });

  it('a deadlock never clears up by itself', () => {
    const w = createWorld('standoff', 1);
    runUntil(w, (x) => x.incidents.length > 0);
    const stuck = w.incidents[0].robots;
    runTo(w, w.tick + 300);
    expect(findCycles(w)).toContainEqual(stuck);
  });

  it('one bellhop on its own never deadlocks', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const w = createWorld(level('standoff', [{ name: 'Bolt', role: 'bellhop', tree: 'bellhop', floor: 0, x: 3 }]), seed);
      runTo(w, 1440);
      expect(summary(w).deadlocks).toBe(0);
      expect(w.robots[0].jobsDone).toBeGreaterThan(3);
    }
  });
});

describe('After You! (livelock)', () => {
  it('Polly and Dash back off politely forever, on every seed', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const w = createWorld('after-you', seed);
      runTo(w, 300);
      const lives = w.incidents.filter((i) => i.kind === 'livelock');
      expect(lives).toHaveLength(1);
      expect(lives[0].robots.sort()).toEqual([0, 1]);
      expect(w.robots.every((r) => r.x >= CORRIDOR.from - 2 && r.x <= CORRIDOR.to + 2)).toBe(true);
      expect(summary(w).deadlocks).toBe(0);
    }
  });

  it('one runner alone shuttles back and forth without trouble', () => {
    const w = createWorld(level('after-you', [{ name: 'Polly', role: 'runner', tree: 'pastryRunner', floor: 0, x: 11 }]));
    runTo(w, 300);
    expect(w.incidents).toEqual([]);
  });

  it('impolite runners meeting head-on in the corridor deadlock instead', () => {
    const blunt = (to: string, from: string): NodeDef => ({
      kind: 'Repeat',
      child: { kind: 'Sequence', children: [{ kind: 'WalkTo', to: from }, { kind: 'WalkTo', to }] },
    });
    const sc = level('after-you', [
      { name: 'Polly', role: 'runner', tree: 'pastryRunner', floor: 0, x: 11 },
      { name: 'Dash', role: 'runner', tree: 'mugRunner', floor: 0, x: 20 },
    ]);
    const w = createWorld(sc);
    // Swap in trees without the polite back-off.
    w.robots[0].tree = loadTree(blunt('cafe', 'kitchen'));
    w.robots[1].tree = loadTree(blunt('kitchen', 'cafe'));
    runTo(w, 100);
    expect(w.incidents[0]?.kind).toBe('deadlock');
    expect(w.incidents[0].things).toEqual(['corridor', 'corridor']);
  });
});

describe('Towel Fight (race)', () => {
  it('two bots read the same job and both deliver it', () => {
    const w = createWorld('towel-fight', 1);
    runTo(w, 1440);
    const doubled = w.jobs.filter((j) => j.doneBy.length > 1);
    expect(doubled.length).toBeGreaterThan(0);
    expect(doubled.every((j) => j.claims > 1)).toBe(true);
    expect(w.incidents.filter((i) => i.kind === 'double')).toHaveLength(doubled.reduce((a, j) => a + j.doneBy.length - 1, 0));
  });

  it('a single towel bot never doubles up', () => {
    const w = createWorld(level('towel-fight', [{ name: 'Fluffy', role: 'housekeeper', tree: 'towelBot', floor: 0, x: 6 }]));
    runTo(w, 1440);
    expect(w.jobs.every((j) => j.claims <= 1)).toBe(true);
    expect(w.jobs.filter((j) => j.done).length).toBeGreaterThan(5);
  });
});

describe('Supply Closet Philosophers (three-way deadlock)', () => {
  it('on its default seed all three housekeepers lock up', () => {
    const w = createWorld('philosophers');
    runUntil(w, (x) => x.incidents.length > 0);
    const inc = w.incidents[0];
    expect(inc.kind).toBe('deadlock');
    expect(inc.robots).toHaveLength(3);
    expect(inc.things.sort()).toEqual(['linen', 'mop', 'soap']);
  });

  it('some seeds get through the whole day', () => {
    const clean = [2, 4, 5, 6].filter((seed) => {
      const w = createWorld('philosophers', seed);
      runTo(w, 1440);
      return summary(w).deadlocks === 0;
    });
    expect(clean.length).toBeGreaterThan(0);
  });
});

describe('VIP Lane (starvation)', () => {
  it('Sudsy waits for the elevator while VIPs are served again and again', () => {
    const w = createWorld('vip-lane', 1);
    runTo(w, 1440);
    const starve = w.incidents.filter((i) => i.kind === 'starvation');
    expect(starve.length).toBeGreaterThan(0);
    expect(starve.every((i) => w.robots[i.robots[0]].name === 'Sudsy')).toBe(true);
    expect(summary(w).deadlocks).toBe(0);
  });
});

describe('locks', () => {
  it('a free thing goes to the highest priority waiter, then the longest waiter', () => {
    const w = createWorld(
      level('vip-lane', [
        { name: 'Low', role: 'runner', tree: 'roomServiceBot', floor: 0, x: SHAFT_X },
        { name: 'High', role: 'runner', tree: 'roomServiceBot', priority: 2, floor: 0, x: SHAFT_X },
      ]),
    );
    const ask = (w: World, waits: number[]) =>
      w.robots.forEach((r, i) => {
        r.tree = loadTree({ kind: 'WaitFor', thing: 'elevator' });
        r.waitingOn = { thing: 'elevator' };
        r.waitSince = waits[i];
      });
    // Low has waited longer, but High has priority.
    ask(w, [0, 5]);
    step(w);
    expect(w.things.elevator.holder).toBe(1);
    // Same priority: whoever waited longest.
    const fair = createWorld(level('vip-lane', [0, 1, 2].map((i) => ({ name: `R${i}`, role: 'runner', tree: 'roomServiceBot', floor: 0, x: SHAFT_X }))));
    ask(fair, [9, 3, 6]);
    step(fair);
    expect(fair.things.elevator.holder).toBe(1);
  });

  it('nobody can ride the elevator without holding it', () => {
    const w = createWorld(level('standoff', [{ name: 'Sneaky', role: 'bellhop', tree: 'bellhop', floor: 0, x: SHAFT_X }]));
    w.robots[0].tree = loadTree({ kind: 'RideTo', floor: '3' });
    step(w);
    expect(w.robots[0].lastStatus[0]).toBe('failure');
    expect(w.robots[0].floor).toBe(0);
  });

  it('holding the elevator lets a robot ride it, and it carries the cart along', () => {
    const w = createWorld(level('standoff', [{ name: 'Bolt', role: 'bellhop', tree: 'bellhop', floor: 0, x: 2 }]));
    w.robots[0].tree = loadTree({
      kind: 'Sequence',
      children: [
        { kind: 'WaitFor', thing: 'cart' },
        { kind: 'WaitFor', thing: 'elevator' },
        { kind: 'WalkTo', to: 'elevator' },
        { kind: 'RideTo', floor: '3' },
        { kind: 'LetGo', thing: 'elevator' },
      ],
    });
    runUntil(w, (x) => x.robots[0].lastStatus[0] === 'success', 100);
    expect(w.robots[0].floor).toBe(3);
    expect(w.things.cart.floor).toBe(3);
    expect(w.things.elevator.holder).toBe(null);
  });
});

describe('guests', () => {
  it('check in, ask for their bags, and write reviews on the way out', () => {
    const w = createWorld('grand-opening', 2);
    runTo(w, 2880);
    expect(w.parties.length).toBeGreaterThan(w.scenario.startParties);
    expect(w.jobs.some((j) => j.kind === 'luggage')).toBe(true);
    expect(w.reviews.length).toBeGreaterThan(0);
    for (const r of w.reviews) {
      expect(r.stars).toBeGreaterThanOrEqual(1);
      expect(r.stars).toBeLessThanOrEqual(5);
      expect(r.text.length).toBeGreaterThan(5);
    }
  });

  it('a room is never given to two parties at once', () => {
    const w = createWorld('grand-opening', 3);
    while (w.tick < 2880) {
      step(w);
      const here = w.parties.filter((p) => p.checkedIn >= 0 && w.guests[p.members[0]].state !== 'gone' && !p.walkedOut).map((p) => p.room);
      expect(new Set(here).size).toBe(here.length);
      for (const p of w.parties) if (w.rooms[p.room].party === p.id) expect(w.rooms[p.room].state).toBe('occupied');
    }
  });
});
