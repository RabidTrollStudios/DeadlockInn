// Shared drawing basics: the hotel's screen geometry, the scene being drawn, and small shape
// helpers used by both the building/robot renderer and the guest art.

import { FLOORS, WIDTH } from '../sim/hotel';
import type { World } from '../sim/types';

export const CELL = 36;
export const FLOOR_H = 132;
export const ROOF = 96;
export const STREET = 44;
export const SLAB = 12;
export const CANVAS_W = WIDTH * CELL;
export const CANVAS_H = ROOF + FLOORS * FLOOR_H + STREET;
export const INK = '#3b2f4a';

/** Where things were last tick, for easing. */
export interface Before {
  robots: { floor: number; x: number }[];
  guests: { floor: number; x: number }[];
  car: number;
}

export interface Scene {
  world: World;
  before: Before | null;
  /** 0..1 progress from last tick to this one. */
  t: number;
  selected: { kind: 'robot' | 'guest' | 'room'; id: number } | null;
  /** Wall-clock milliseconds, for blinking and bobbing only. Never fed back into the sim. */
  now: number;
}

export function floorTop(floor: number): number {
  return ROOF + (FLOORS - 1 - floor) * FLOOR_H;
}

/** The y of the floor surface people stand on. */
export function floorLine(floor: number): number {
  return floorTop(floor) + FLOOR_H - SLAB;
}

/** The x of a cell's middle. */
export const cx = (x: number) => x * CELL + CELL / 2;

/** Eases between two values; big jumps (teleports, new runs) snap instead. */
export function ease(a: number, b: number, t: number, snap = 2) {
  return Math.abs(b - a) > snap ? b : a + (b - a) * t;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, stroke = true) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) ctx.stroke();
}

export function tri(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 12) {
  ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  if (color === '#fff') {
    ctx.fillStyle = 'rgba(59,47,74,0.7)';
    const w = ctx.measureText(text).width + 8;
    roundRect(ctx, x - w / 2, y - size + 1, w, size + 3, 4);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** A speech bubble whose tail points down at `at`, `rise` pixels above it. */
export function bubble(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, text: string, fill: string, rise = 98, size = 11) {
  ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
  const width = ctx.measureText(text).width + 14;
  const height = size + 9;
  const x = Math.max(4, Math.min(CANVAS_W - width - 4, at.x - width / 2));
  const y = at.y - rise;
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, width, height, 8);
  ctx.fill();
  ctx.stroke();
  tri(ctx, at.x - 5, y + height, at.x + 5, y + height, at.x, y + height + 8);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 7, y + size + 3);
}
