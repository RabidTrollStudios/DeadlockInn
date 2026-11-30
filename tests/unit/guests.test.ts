import { describe, expect, it } from 'vitest';
import { planDay, upcoming } from '../../src/sim/bookings';
import { eventAt, EVENTS } from '../../src/sim/events';
import { bookParty, finishJob, LIFT_SEATS, partyJobs, postJob } from '../../src/sim/guests';
import { LIFT_X } from '../../src/sim/hotel';
import { ACTIVITIES, appeal, liveTick, moodOf, moodParts, rankActivities, type Chooser } from '../../src/sim/life';
import { dailySqueak, managerReply } from '../../src/sim/news';
import { neighbours, raidNextDoor } from '../../src/sim/quirks';
import { starsFor } from '../../src/sim/reviews';
import { scenarioById } from '../../src/sim/scenarios';
import { FULL, NEEDS, SPECIES, SPECIES_IDS, TRAITS } from '../../src/sim/species';
import { choosePurpose, PURPOSES } from '../../src/sim/trips';
import type { ScenarioDef, World } from '../../src/sim/types';
import { createWorld, runTo, step } from '../../src/sim/world';

const full = () => Object.fromEntries(NEEDS.map((n) => [n, FULL])) as Chooser['needs'];
const chooser = (over: Partial<Chooser> = {}): Chooser => ({ species: 'bunny', trait: 'calm', kid: false, needs: full(), ...over });

/** A quiet level with no robots, for watching guests on their own. */
function quiet(extra: Partial<ScenarioDef> = {}): ScenarioDef {
  return { ...scenarioById('after-you'), robots: [], ...extra };
}

describe('species and traits', () => {
  it('every species has a full set of lines, needs and floor preferences', () => {
    expect(SPECIES_IDS).toHaveLength(12);
    for (const sp of Object.values(SPECIES)) {
      for (const n of NEEDS) expect(sp.decay[n], `${sp.id} ${n}`).toBeGreaterThan(0);
      for (const a of [...sp.likes, ...sp.dislikes]) expect(ACTIVITIES[a], `${sp.id} ${a}`).toBeDefined();
      expect(sp.hello.length * sp.signoff.length * sp.opener.length).toBeGreaterThan(0);
      expect(['high', 'low', 'any']).toContain(sp.floors);
    }
  });

  it('trait likes are real activities', () => {
    for (const t of Object.values(TRAITS)) for (const a of t.likes) expect(ACTIVITIES[a], t.id).toBeDefined();
  });
});

describe('choosing what to do', () => {
  it('the more a need has run down, the more its activities appeal', () => {
    const hungry = chooser({ needs: { ...full(), hunger: 100 } });
    expect(appeal(ACTIVITIES.snack, hungry, 12)!).toBeGreaterThan(appeal(ACTIVITIES.snack, chooser(), 12)!);
  });

  it('species likes and dislikes tip the balance', () => {
    const needs = { ...full(), hygiene: 400 };
    const duck = appeal(ACTIVITIES.bath, chooser({ species: 'duck', needs }), 12)!;
    const cat = appeal(ACTIVITIES.bath, chooser({ species: 'cat', needs }), 12)!;
    expect(duck - cat).toBe(650);
  });

  it('kids, grown-ups, hours and company limit what can be chosen', () => {
    expect(appeal(ACTIVITIES.pillowFort, chooser(), 12)).toBeNull();
    expect(appeal(ACTIVITIES.pillowFort, chooser({ kid: true }), 12)).not.toBeNull();
    expect(appeal(ACTIVITIES.guitar, chooser({ kid: true }), 12)).toBeNull();
    expect(appeal(ACTIVITIES.stargaze, chooser(), 12)).toBeNull();
    expect(appeal(ACTIVITIES.stargaze, chooser({ species: 'owl' }), 23)).not.toBeNull();
    expect(appeal(ACTIVITIES.boardGame, chooser(), 12)).toBeNull();
    expect(appeal(ACTIVITIES.boardGame, chooser({ company: true }), 12)).not.toBeNull();
    expect(appeal(ACTIVITIES.eat, chooser(), 12)).toBeNull();
  });

  it('owls sleep by day and are up at night', () => {
    expect(appeal(ACTIVITIES.sleep, chooser({ species: 'owl' }), 12)).not.toBeNull();
    expect(appeal(ACTIVITIES.sleep, chooser({ species: 'owl' }), 23)).toBeNull();
    expect(appeal(ACTIVITIES.sleep, chooser({ species: 'bunny' }), 23)).not.toBeNull();
  });

  it('ranking with no jitter is stable, best first, and event bonuses move things up', () => {
    const g = chooser({ needs: { ...full(), fun: 300 } });
    const a = rankActivities(g, 12, () => 0);
    expect(a).toEqual(rankActivities(g, 12, () => 0));
    for (let i = 1; i < a.length; i++) expect(a[i - 1].score).toBeGreaterThanOrEqual(a[i].score);
    const boosted = rankActivities(g, 12, () => 0, { postcard: 5000 });
    expect(boosted[0].activity.id).toBe('postcard');
  });
});

describe('needs and mood', () => {
  it('needs drain every other tick awake, and slower asleep', () => {
    const awake = full();
    const asleep = full();
    for (let t = 0; t < 60; t++) {
      liveTick(awake, 'bear', ACTIVITIES.read, t);
      liveTick(asleep, 'bear', ACTIVITIES.sleep, t);
    }
    expect(asleep.hunger).toBeGreaterThan(awake.hunger);
    expect(asleep.energy).toBe(FULL);
    expect(awake.hunger).toBe(FULL - 30 * SPECIES.bear.decay.hunger);
  });

  it('a trait drains its need faster', () => {
    const plain = full();
    const foodie = full();
    for (let t = 0; t < 20; t++) {
      liveTick(plain, 'cat', null, t);
      liveTick(foodie, 'cat', null, t, 'foodie');
    }
    expect(foodie.hunger).toBe(plain.hunger - 10);
  });

  it('mood stays within 0-100 and its parts add up', () => {
    expect(moodOf(full(), 0, 0)).toBe(100);
    expect(moodOf({ ...full(), hunger: 0, energy: 0, hygiene: 0, fun: 0, social: 0 }, 50, 0)).toBe(0);
    const needs = { hunger: 500, energy: 700, hygiene: 300, fun: 900, social: 600 };
    const p = moodParts(needs, 10, 5);
    expect(moodOf(needs, 10, 5)).toBe(p.average + p.lowest - p.grievance + p.boost);
  });
});

describe('parties and the front desk', () => {
  it('parties of one to four share a room; children only come with a grown-up', () => {
    const w = createWorld(quiet({ startParties: 0, arrive: 0 }), 3);
    for (let i = 0; i < 25; i++) bookParty(w, i, true);
    for (const p of w.parties) {
      expect(p.members.length).toBeGreaterThanOrEqual(1);
      expect(p.members.length).toBeLessThanOrEqual(4);
      expect(w.guests[p.members[0]].kid).toBe(false);
      expect(w.rooms[p.room].party).toBe(p.id);
    }
    expect(w.parties.some((p) => p.members.some((id) => w.guests[id].kid))).toBe(true);
  });

  it('parties check in in the order they arrived', () => {
    const w = createWorld(quiet({ startParties: 0, arrive: 0 }), 4);
    const order = [0, 1, 2].map((i) => bookParty(w, i, false).id);
    const checked: number[] = [];
    while (checked.length < 3 && w.tick < 400) {
      step(w);
      for (const p of w.parties) if (p.checkedIn >= 0 && !checked.includes(p.id)) checked.push(p.id);
    }
    expect(checked).toEqual(order);
  });

  it('a party kept waiting too long in line may walk out, leaving the room free', () => {
    const w = createWorld(quiet({ startParties: 0, arrive: 0 }), 5);
    for (let i = 0; i < 4; i++) bookParty(w, i, false);
    w.deskBusyUntil = 1_000_000;
    runTo(w, 400);
    const gone = w.parties.filter((p) => p.walkedOut);
    expect(gone.length).toBeGreaterThan(0);
    for (const p of gone) expect(w.rooms[p.room].party === null || w.rooms[p.room].party !== p.id).toBe(true);
    expect(w.reviews.some((r) => /never reached the front desk/.test(r.text) || r.highlights.includes('missing'))).toBe(true);
  });

  it('no more than four guests ride the guest lift at once', () => {
    const w = createWorld('grand-opening', 2);
    while (w.tick < 1000) {
      step(w);
      const riding = w.guests.filter((g) => g.state !== 'gone' && g.x === LIFT_X && g.lift > 0).length;
      expect(riding).toBeLessThanOrEqual(LIFT_SEATS);
    }
  });
});

describe('requests and deliveries', () => {
  it('a guest who wants a bath in a room with no towels rings for some, once', () => {
    const w = createWorld({ ...scenarioById('towel-fight'), robots: [], startParties: 0, arrive: 0 }, 1);
    const party = bookParty(w, 0, true);
    const g = w.guests[party.members[0]];
    w.rooms[0].towels = 0;
    // Nobody delivers here, so the guest keeps wanting a bath and keeps deciding.
    for (let t = 0; t < 300; t++) {
      for (const m of party.members) w.guests[m].needs.hygiene = 0;
      step(w);
    }
    const towels = partyJobs(w, party).filter((j) => j.kind === 'towels');
    expect(towels).toHaveLength(1);
    expect(party.members).toContain(towels[0].guest);
    expect(g.mood).toBeGreaterThanOrEqual(0);
  });

  it('without towel robots, the day shift restocks instead of posting a job', () => {
    const w = createWorld(quiet({ startParties: 0, arrive: 0 }), 1);
    const party = bookParty(w, 0, true);
    w.rooms[0].towels = 0;
    for (const m of party.members) w.guests[m].needs.hygiene = 0;
    runTo(w, 60);
    expect(w.jobs.filter((j) => j.kind === 'towels')).toHaveLength(0);
  });

  it('deliveries change the room and the guest; a second delivery is a double', () => {
    const w = createWorld(scenarioById('grand-opening'), 1);
    const party = bookParty(w, 24, true);
    const g = w.guests[party.members[0]];
    const robot = w.robots[0];
    const towels = postJob(w, 'towels', 24, g.id)!;
    const before = w.rooms[24].towels;
    finishJob(w, towels, robot);
    expect(w.rooms[24].towels).toBeGreaterThan(before);
    const meal = postJob(w, 'roomService', 24, g.id)!;
    finishJob(w, meal, robot);
    expect(g.meal).toBe(true);
    finishJob(w, meal, w.robots[1]);
    expect(w.incidents.at(-1)!.kind).toBe('double');
    expect(g.diary.some((d) => d.kind === 'double')).toBe(true);
  });
});

describe('guests notice robot trouble', () => {
  it('walking past a standoff goes in the diary', () => {
    const w = createWorld('standoff', 1);
    while (w.cycles.length === 0 && w.tick < 2000) step(w);
    const stuck = w.robots[w.cycles[0][0]];
    const g = w.guests.find((x) => x.state === 'inRoom')!;
    g.floor = stuck.floor;
    g.x = stuck.x;
    g.lift = 0;
    step(w);
    expect(g.diary.some((d) => d.kind === 'witness' && /standoff/.test(d.text))).toBe(true);
  });

  it('the Standoff leaves guests with stories to tell', () => {
    const w = createWorld('standoff', 1);
    runTo(w, 1440);
    expect(w.guests.some((g) => g.diary.some((d) => d.kind === 'witness'))).toBe(true);
  });
});

describe('quirks', () => {
  it('rooms have neighbours only on their own floor', () => {
    const w = createWorld('standoff', 1);
    expect(neighbours(w, w.rooms[0]).map((r) => r.number)).toEqual([102]);
    expect(neighbours(w, w.rooms[6]).map((r) => r.number)).toEqual([201, 203]);
    expect(neighbours(w, w.rooms[4]).map((r) => r.number)).toEqual([104]);
  });

  it('a raccoon with an empty minibar helps itself to next door', () => {
    const w = createWorld(quiet({ startParties: 0, arrive: 0 }), 1);
    const a = bookParty(w, 0, true);
    bookParty(w, 1, true);
    const raccoon = w.guests[a.members[0]];
    raccoon.species = 'raccoon';
    w.rooms[0].minibar = 0;
    w.rooms[1].minibar = 2;
    expect(raidNextDoor(w, raccoon)).toBe(true);
    expect([w.rooms[0].minibar, w.rooms[1].minibar]).toEqual([1, 1]);
    expect(raidNextDoor(w, w.guests[w.parties[1].members[0]])).toBe(w.guests[w.parties[1].members[0]].species === 'raccoon');
  });
});

describe('reviews, news and the calendar', () => {
  it('stars come in halves from 1 to 5, and anything missing costs half a star', () => {
    expect(starsFor(100, 0)).toBe(5);
    expect(starsFor(0, 0)).toBe(1);
    expect(starsFor(70, 1)).toBe(3);
    expect(starsFor(70, 0)).toBe(3.5);
  });

  it('every review has a title, the species voice and a manager reply', () => {
    const w = createWorld('grand-opening', 1);
    runTo(w, 2880);
    expect(w.reviews.length).toBeGreaterThan(5);
    for (const r of w.reviews) {
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.text.startsWith(SPECIES[r.species].opener)).toBe(true);
      expect(r.reply).toBe(managerReply(r.stars, r.highlights));
    }
  });

  it('the Daily Squeak leads with the day biggest story', () => {
    const w = createWorld('standoff', 1);
    runTo(w, 1440);
    const paper = dailySqueak(w, 1);
    expect(paper.length).toBeGreaterThan(0);
    expect(paper.length).toBeLessThanOrEqual(3);
    expect(dailySqueak(createWorld('standoff', 1), 1)[0].headline).toBe('QUIET DAY AT THE INN');
  });

  it('the calendar plans each day ahead, in order, and books the conference at 16:00', () => {
    const w = createWorld('grand-opening', 1);
    const ticks = w.bookings.map((b) => b.tick);
    expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
    const group = w.bookings.filter((b) => b.group !== null);
    expect(group).toHaveLength(4);
    expect(group[0].tick).toBe(120);
    expect(upcoming(w, 3)).toHaveLength(3);
    const again = createWorld('grand-opening', 1);
    expect(again.bookings).toEqual(w.bookings);
    const before = w.bookings.length;
    planDay(w);
    expect(w.bookings.length).toBeGreaterThan(before);
  });

  it('events run at their hours and trips fit the party', () => {
    expect(eventAt(16 * 60 - 14 * 60)?.id).toBe('cocoa');
    expect(eventAt(0)).toBeNull();
    for (const e of EVENTS) for (const a of Object.keys(e.bonus)) expect(ACTIVITIES[a], e.id).toBeDefined();
    const w: World = createWorld('standoff', 1);
    for (let size = 1; size <= 4; size++) {
      const p = choosePurpose(w, size);
      expect(size).toBeGreaterThanOrEqual(p.minSize);
      expect(size).toBeLessThanOrEqual(p.maxSize);
    }
    for (const p of Object.values(PURPOSES)) for (const a of Object.keys(p.likes)) expect(ACTIVITIES[a], p.id).toBeDefined();
  });

  it('the mood log gets a point every half hour', () => {
    const w = createWorld('towel-fight', 1);
    runTo(w, 300);
    expect(w.moodLog).toHaveLength(10);
    for (const m of w.moodLog) expect(m).toBeGreaterThanOrEqual(0);
  });
});
