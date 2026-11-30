// The levels. Each one puts a small crew in the hotel with trees that show one hazard.

import type { ScenarioDef } from './types';

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'standoff',
    name: 'The Standoff',
    hazard: 'Deadlock',
    blurb:
      'Bolt the bellhop grabs the cart, then waits for the elevator. Sudsy the launderbot grabs the elevator, then waits for the cart. Usually they take turns. Usually.',
    ticks: 1440,
    seed: 1,
    jobs: ['luggage', 'laundry'],
    arrive: 25,
    stock: { towels: 3, minibar: 3 },
    startParties: 8,
    robots: [
      { name: 'Bolt', role: 'bellhop', tree: 'bellhop', floor: 0, x: 3 },
      { name: 'Sudsy', role: 'launderbot', tree: 'launderbot', floor: 0, x: 5 },
    ],
  },
  {
    id: 'after-you',
    name: 'After You!',
    hazard: 'Livelock',
    blurb:
      'Polly carries pastries to the cafe while Dash carries mugs back, both through the one-robot service corridor. They are both very, very polite.',
    ticks: 720,
    seed: 1,
    jobs: [],
    arrive: 10,
    stock: { towels: 3, minibar: 3 },
    startParties: 6,
    robots: [
      { name: 'Polly', role: 'runner', tree: 'pastryRunner', floor: 0, x: 11 },
      { name: 'Dash', role: 'runner', tree: 'mugRunner', floor: 0, x: 20 },
    ],
  },
  {
    id: 'towel-fight',
    name: 'Towel Fight',
    hazard: 'Race condition',
    blurb:
      'Three towel bots read the job board, then sign up for a job a moment later. Nobody checks the board twice.',
    ticks: 1440,
    seed: 1,
    jobs: ['towels'],
    arrive: 15,
    stock: { towels: 1, minibar: 3 },
    startParties: 15,
    robots: [
      { name: 'Fluffy', role: 'housekeeper', tree: 'towelBot', floor: 0, x: 6 },
      { name: 'Terry', role: 'housekeeper', tree: 'towelBot', floor: 0, x: 7 },
      { name: 'Wooly', role: 'housekeeper', tree: 'towelBot', floor: 0, x: 8 },
    ],
  },
  {
    id: 'philosophers',
    name: 'Supply Closet Philosophers',
    hazard: 'Deadlock (three-way)',
    blurb:
      'Three housekeepers share the linen, the soap and the mop. Each one needs two of them, and each one reaches for its first before its second.',
    ticks: 1440,
    seed: 6,
    jobs: ['makeBed', 'scrubBath', 'mopFloor'],
    arrive: 15,
    stock: { towels: 3, minibar: 3 },
    startParties: 12,
    robots: [
      { name: 'Linnea', role: 'housekeeper', tree: 'bedMaker', floor: 0, x: 5 },
      { name: 'Bubbles', role: 'housekeeper', tree: 'bathScrubber', floor: 0, x: 7 },
      { name: 'Moppet', role: 'housekeeper', tree: 'floorMopper', floor: 0, x: 9 },
    ],
  },
  {
    id: 'vip-lane',
    name: 'VIP Lane',
    hazard: 'Starvation',
    blurb:
      'Three VIP room-service bots always get the elevator first. Sudsy has a load of laundry and all the patience in the world. It will need it.',
    ticks: 1440,
    seed: 1,
    jobs: ['roomService', 'laundry'],
    arrive: 25,
    stock: { towels: 3, minibar: 0 },
    startParties: 18,
    robots: [
      { name: 'Zippy', role: 'runner', tree: 'vipRunner', priority: 2, floor: 0, x: 10 },
      { name: 'Zappy', role: 'runner', tree: 'vipRunner', priority: 2, floor: 0, x: 11 },
      { name: 'Zoomy', role: 'runner', tree: 'vipRunner', priority: 2, floor: 0, x: 12 },
      { name: 'Sudsy', role: 'launderbot', tree: 'launderbot', floor: 0, x: 4 },
    ],
  },
  {
    id: 'grand-opening',
    name: 'Grand Opening',
    hazard: 'Everything at once',
    blurb: 'The whole crew on a full day. Every tree has its own little mistake. How long until something gets stuck?',
    ticks: 2880,
    seed: 1,
    jobs: ['luggage', 'laundry', 'towels', 'roomService', 'makeBed', 'scrubBath', 'mopFloor'],
    arrive: 30,
    stock: { towels: 2, minibar: 1 },
    startParties: 10,
    group: { name: 'the Knitting Circle', hour: 16, parties: 4 },
    robots: [
      { name: 'Bolt', role: 'bellhop', tree: 'bellhop', floor: 0, x: 22 },
      { name: 'Rivet', role: 'bellhop', tree: 'bellhop', floor: 0, x: 24 },
      { name: 'Sudsy', role: 'launderbot', tree: 'launderbot', floor: 0, x: 4 },
      { name: 'Fluffy', role: 'housekeeper', tree: 'towelBot', floor: 0, x: 6 },
      { name: 'Zippy', role: 'runner', tree: 'roomServiceBot', floor: 0, x: 10 },
      { name: 'Zappy', role: 'runner', tree: 'roomServiceBot', floor: 0, x: 11 },
      { name: 'Linnea', role: 'housekeeper', tree: 'bedMaker', floor: 0, x: 5 },
      { name: 'Bubbles', role: 'housekeeper', tree: 'bathScrubber', floor: 0, x: 7 },
      { name: 'Moppet', role: 'housekeeper', tree: 'floorMopper', floor: 0, x: 9 },
    ],
  },
];

export function scenarioById(id: string): ScenarioDef {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
