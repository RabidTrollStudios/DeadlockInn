// The Daily Squeak: the inn's newspaper, written fresh each morning from what guests saw and did
// the day before. Headlines come from the day's biggest moments, so a standoff in the service
// corridor makes the front page.

import { clockOf } from './hotel';
import { SPECIES } from './species';
import type { DiaryEntry, World } from './types';

export interface Story {
  headline: string;
  body: string;
}

const HEADLINES: Partial<Record<DiaryEntry['kind'], string[]>> = {
  witness: ['ROBOTS IN STANDOFF: GUESTS DELIGHTED', 'CORRIDOR DRAMA ENTERS DAY TWO', 'LOCAL ROBOTS REFUSE TO BUDGE', 'NOBODY MOVES, EVERYBODY WATCHES'],
  double: ['TOWEL SURPLUS ROCKS ROOM', 'TWO DELIVERIES, ONE ORDER, ZERO REGRETS', 'ROBOTS DISAGREE ON WHO DID IT FIRST'],
  missing: ['WHERE IS IT? GUESTS STILL WAITING', 'MYSTERY OF THE VANISHING ORDER'],
  complaint: ['FRONT DESK HEARS IT ALL', 'GUEST "HAS WORDS" WITH DESK'],
  restless: ['THIN WALLS, LOUD SNORES', 'NIGHT OF A THOUSAND HOOTS'],
  birthday: ['CAKE ARRIVES, CANDLES LIT, ROBOTS BEEP', 'HAPPY BIRTHDAY FROM THE INN'],
  treat: ['FUN FOR ALL AT THE INN', 'ACTIVITIES PACKED AND POPULAR'],
  chat: ['NEW FRIENDS MADE OVER COCOA'],
};

/** Every diary moment from one game day (counted from 14:00 like the clock). */
function momentsOn(w: World, day: number): (DiaryEntry & { who: string; species: string })[] {
  const out: (DiaryEntry & { who: string; species: string })[] = [];
  for (const g of w.guests) for (const d of g.diary) if (clockOf(d.tick).day === day) out.push({ ...d, who: g.name, species: g.species });
  return out;
}

/** The newspaper for a day: up to three stories, biggest first. */
export function dailySqueak(w: World, day = clockOf(w.tick).day): Story[] {
  const moments = momentsOn(w, day)
    .filter((m) => HEADLINES[m.kind])
    .sort((a, b) => b.weight - a.weight || a.tick - b.tick);
  const stories: Story[] = [];
  const used = new Set<string>();
  for (const m of moments) {
    if (stories.length === 3 || used.has(m.kind)) continue;
    used.add(m.kind);
    const lines = HEADLINES[m.kind]!;
    const headline = lines[(m.tick + m.who.length) % lines.length];
    stories.push({ headline, body: `"${m.text}" said ${m.who}, a ${SPECIES[m.species]?.name ?? m.species} staying at the inn.` });
  }
  if (stories.length === 0) stories.push({ headline: 'QUIET DAY AT THE INN', body: 'Nothing much happened. The robots polished the elevator buttons.' });
  return stories;
}

/** The manager's reply to a review below three stars. Everyone else gets a thank-you. */
export function managerReply(stars: number, highlights: string[]): string {
  if (stars >= 3) return 'Thank you for staying with us! The robots say beep.';
  if (highlights.includes('witness')) return 'We are sorry about the robot standoff. We have asked them to talk it out.';
  if (highlights.includes('missing')) return 'We are so sorry your order went missing. A robot has been assigned to look for it.';
  if (highlights.includes('restless')) return 'We are looking into thicker walls. And quieter bears.';
  if (highlights.includes('waited')) return 'Sorry for the wait. Our robots are very polite, which sometimes makes them slow.';
  return 'We are sorry your stay was not perfect. Please come back and let us try again.';
}
