// Ambience: the sky changes through the day (sunrise, sunset, stars), clouds drift past the
// roof, cars pass on the street, the elevator's landing doors slide open when the car stops,
// and robot wheels turn as they roll. All drawing only: nothing here touches the world.

import { CAR_TICKS, clockOf, FLOORS, SHAFT_X } from '../sim/hotel';
import type { World } from '../sim/types';
import { CANVAS_H, CANVAS_W, circle, cx, ellipse, floorLine, INK, line, ROOF, roundRect, STREET } from './canvas';

/** Sky colours (top, bottom) at key minutes of the day; the sky blends between them. */
const SKY: [number, string, string][] = [
  [0, '#1d2148', '#3b3f73'],
  [5 * 60, '#1d2148', '#3b3f73'],
  [6 * 60, '#f7a07c', '#ffd7a8'],
  [7 * 60 + 30, '#9fd3f2', '#d9f0fb'],
  [18 * 60, '#9fd3f2', '#d9f0fb'],
  [19 * 60 + 30, '#f08c6a', '#ffcf8a'],
  [21 * 60, '#1d2148', '#3b3f73'],
  [24 * 60, '#1d2148', '#3b3f73'],
];

function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

/** The sky's top and bottom colours for a tick, and how dark it is (0 day, 1 night). */
export function skyAt(tick: number): { top: string; bottom: string; dark: number } {
  const { hour, minute } = clockOf(tick);
  const m = hour * 60 + minute;
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1][0] <= m) i++;
  const [m0, top0, bot0] = SKY[i];
  const [m1, top1, bot1] = SKY[i + 1];
  const t = m1 === m0 ? 0 : (m - m0) / (m1 - m0);
  const dark = hour >= 21 || hour < 5 ? 1 : hour === 5 || (hour === 20 && minute >= 30) ? 0.5 : 0;
  return { top: mix(top0, top1, t), bottom: mix(bot0, bot1, t), dark };
}

export function drawSkyGradient(ctx: CanvasRenderingContext2D, tick: number) {
  const sky = skyAt(tick);
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, sky.top);
  g.addColorStop(1, sky.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  if (sky.dark > 0) {
    ctx.globalAlpha = sky.dark;
    ctx.fillStyle = '#fff8c9';
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 263) % CANVAS_W, (i * 47) % (ROOF - 20), 2, 2);
    ctx.globalAlpha = 1;
  }
}

/** Puffy clouds drifting above the roof. Paused scenes freeze them (now is 0). */
export function drawClouds(ctx: CanvasRenderingContext2D, tick: number, now: number) {
  const dark = skyAt(tick).dark;
  ctx.fillStyle = dark > 0 ? 'rgba(200,200,230,0.25)' : 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 5; i++) {
    const speed = 0.006 + i * 0.002;
    const x = ((i * 271 + now * speed) % (CANVAS_W + 160)) - 80;
    const y = 18 + ((i * 37) % 40);
    for (const [dx, dy, r] of [
      [0, 0, 14],
      [16, -6, 16],
      [32, 0, 12],
      [14, 6, 13],
    ])
      ellipse(ctx, x + dx, y + dy, r * 1.2, r * 0.8, false);
  }
}

const CARS = ['#e05a5a', '#3fb6b2', '#f2c14e', '#7a4f7f'];

/** A couple of little cars driving along the street, one each way. */
export function drawTraffic(ctx: CanvasRenderingContext2D, now: number) {
  const road = CANVAS_H - STREET + 26;
  for (let i = 0; i < 2; i++) {
    const dir = i === 0 ? 1 : -1;
    const travel = (now * (0.05 + i * 0.02) + i * 500) % (CANVAS_W + 200);
    const x = dir > 0 ? travel - 100 : CANVAS_W + 100 - travel;
    const y = road + i * 8;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillStyle = CARS[i];
    roundRect(ctx, x - 22, y - 12, 44, 10, 4);
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, x - 12 + dir * 2, y - 20, 22, 9, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bfe6fb';
    ctx.fillRect(x - 9 + dir * 2, y - 18, 16, 5);
    wheel(ctx, x - 13, y - 1, 4, (dir * travel) / 4);
    wheel(ctx, x + 13, y - 1, 4, (dir * travel) / 4);
    ctx.fillStyle = '#ffe27a';
    circle(ctx, x + dir * 21, y - 8, 2);
  }
}

/** A wheel with spokes, turned to `angle` (radians). */
export function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number) {
  ctx.fillStyle = INK;
  circle(ctx, x, y, r);
  ctx.strokeStyle = '#9a96ad';
  ctx.lineWidth = 1;
  for (let k = 0; k < 2; k++) {
    const a = angle + (k * Math.PI) / 2;
    line(ctx, x - Math.cos(a) * (r - 1), y - Math.sin(a) * (r - 1), x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1));
  }
}

/** How far a robot's antenna tip leans: a wobble while it rolls, a tremble while it fumes. */
export function antennaLean(id: number, moving: boolean, angry: boolean, now: number): number {
  if (angry) return Math.sin(now / 35 + id) * 2.5;
  if (moving) return Math.sin(now / 90 + id) * 3;
  return Math.sin(now / 700 + id) * 0.6;
}

/**
 * The service elevator's sliding doors on every floor. They open on the floor where the car
 * is standing still, and stay shut everywhere else.
 */
export function drawLandingDoors(ctx: CanvasRenderingContext2D, w: World, carFloor: number) {
  const still = w.car.timer === 0 && w.car.dir === 0;
  const x = cx(SHAFT_X);
  for (let f = 0; f < FLOORS; f++) {
    const open = still && Math.abs(carFloor - f) < 1 / CAR_TICKS ? 1 : 0;
    const y = floorLine(f);
    const half = 26 * (1 - open * 0.85);
    ctx.fillStyle = 'rgba(176,170,200,0.55)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - 26, y - 72, half, 72);
    ctx.strokeRect(x - 26, y - 72, half, 72);
    ctx.fillRect(x + 26 - half, y - 72, half, 72);
    ctx.strokeRect(x + 26 - half, y - 72, half, 72);
    ctx.fillStyle = open ? '#7cf07c' : '#e0703c';
    circle(ctx, x + 30, y - 78, 2.5);
  }
}
