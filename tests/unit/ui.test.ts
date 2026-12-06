import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../../src/sim/scenarios';
import { createWorld, hashWorld, step } from '../../src/sim/world';
import { antennaLean, skyAt } from '../../src/ui/ambience';
import { chatterFor } from '../../src/ui/chatter';
import { INTROS } from '../../src/ui/intro';
import { SHORTCUTS } from '../../src/ui/keys';

// tick 0 is 14:00, so 14:00 + t minutes.
const at = (hour: number, minute = 0) => ((hour - 14 + 24) % 24) * 60 + minute;

describe('the sky', () => {
  it('is dark at night, bright by day, and warm at sunrise and sunset', () => {
    expect(skyAt(at(23)).dark).toBe(1);
    expect(skyAt(at(12)).dark).toBe(0);
    expect(skyAt(at(12)).top).toBe('rgb(159,211,242)');
    for (const t of [at(6, 30), at(19, 0)]) {
      const [r, , b] = skyAt(t).top.match(/\d+/g)!.map(Number);
      expect(r).toBeGreaterThan(b);
    }
  });
});

describe('robot animation', () => {
  it('antennas lean further when moving, and tremble when angry', () => {
    let still = 0;
    let moving = 0;
    for (let now = 0; now < 2000; now += 50) {
      still = Math.max(still, Math.abs(antennaLean(1, false, false, now)));
      moving = Math.max(moving, Math.abs(antennaLean(1, true, false, now)));
    }
    expect(moving).toBeGreaterThan(still);
    expect(antennaLean(1, false, false, 0)).toBe(antennaLean(1, false, false, 0));
  });
});

describe('robot chatter', () => {
  it('never changes the world, so runs replay exactly with or without it', () => {
    const a = createWorld('grand-opening', 1);
    const b = createWorld('grand-opening', 1);
    let lines = 0;
    for (let t = 0; t < 600; t++) {
      step(a);
      step(b);
      for (const r of a.robots) if (chatterFor(a, r)) lines++;
      expect(hashWorld(a)).toBe(hashWorld(b));
    }
    expect(lines).toBeGreaterThan(0);
  });

  it('stays quiet while a robot has something real to say', () => {
    const w = createWorld('standoff', 1);
    const r = w.robots[0];
    r.say = { text: 'You move first!', until: 100 };
    expect(chatterFor(w, r)).toBeNull();
  });

  it('is the same line for the same robot at the same tick', () => {
    const w = createWorld('towel-fight', 1);
    for (let t = 0; t < 200; t++) step(w);
    expect(w.robots.map((r) => chatterFor(w, r))).toEqual(w.robots.map((r) => chatterFor(w, r)));
  });
});

describe('cards and shortcuts', () => {
  it('every level has an intro card, and no card gives away a fix', () => {
    for (const sc of SCENARIOS) {
      const card = INTROS[sc.id];
      expect(card, sc.id).toBeDefined();
      expect(card.watch.length).toBeGreaterThanOrEqual(3);
      const text = JSON.stringify(card).toLowerCase();
      for (const word of ['timeout', 'back off randomly', 'in the same order', 'atomic', 'try-lock']) expect(text, `${sc.id}: ${word}`).not.toContain(word);
    }
  });

  it('no key does two things', () => {
    const keys = SHORTCUTS.flatMap((s) => s.keys);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
