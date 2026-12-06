// Robot chatter: things robots mutter while they work, wait or pass each other. Chosen from the
// tick and the robot's id, never from the world's random streams, and drawn only: the world
// never sees any of it, so every run plays out exactly the same with or without it.

import type { Robot, World } from '../sim/types';

const WORKING: Record<string, string[]> = {
  bellhop: ['Mind the bags!', 'Lift with the wheels, not the back.', 'This suitcase is mostly snacks.'],
  launderbot: ['Spin cycle, spin cycle!', 'Whites with whites. Always.', 'Who puts a sock in a towel?'],
  housekeeper: ['Fluffy towels, fluffy heart.', 'Hospital corners, every time.', 'Sparkle sparkle.'],
  runner: ['Hot soup, coming through!', 'Do not spill, do not spill.', 'Zoom zoom!'],
};

const IDLE = ['Nothing to do. Polishing my antenna.', 'Is it break time? It feels like break time.', 'Beep. Boop. Bored.', 'Counting the ceiling tiles again.'];

const WAITING = ['Any minute now...', 'I will just wait here. Patiently.', 'Still waiting. Still polite.', 'Is anyone using that? Asking nicely.'];

/** How often a robot speaks up, in ticks, and how long a line stays up. */
const EVERY = 160;
const SHOWS = 22;

function pickLine(lines: string[], r: Robot, tick: number): string {
  return lines[(r.id + Math.floor(tick / EVERY)) % lines.length];
}

/** A robot passing another one going the other way says hello. */
function greeting(w: World, r: Robot): string | null {
  if (r.riding || r.moveTo === null) return null;
  const other = w.robots.find((o) => o !== r && !o.riding && o.floor === r.floor && Math.abs(o.x - r.x) <= 1 && o.dir === -r.dir && o.moveTo !== null);
  if (!other || r.id > other.id) return null;
  return `Hi ${other.name}!`;
}

/** What a robot is muttering right now, if anything. Robots with something real to say keep it. */
export function chatterFor(w: World, r: Robot): string | null {
  if (r.say) return null;
  const hello = greeting(w, r);
  if (hello) return hello;
  // Each robot speaks in its own slot, so they don't all talk at once.
  const phase = (w.tick + r.id * 37) % EVERY;
  if (phase >= SHOWS) return null;
  if (r.mood === 'idle') return pickLine(IDLE, r, w.tick);
  if (r.mood === 'worried') return pickLine(WAITING, r, w.tick);
  if (r.mood === 'happy' && r.job !== null) return pickLine(WORKING[r.role] ?? IDLE, r, w.tick);
  return null;
}
