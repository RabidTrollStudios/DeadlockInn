// The street and the front of house: a taxi pulls up for arriving and departing parties, the
// lobby sign announces the inn's events, and guests who badly need something think about it.

import { eventAt, nextEvent } from '../sim/events';
import { LIFT_X, PLACES } from '../sim/hotel';
import type { Guest, World } from '../sim/types';
import type { Need } from '../sim/species';
import { CANVAS_W, CELL, circle, cx, ellipse, floorLine, floorTop, INK, label, line, roundRect, STREET, CANVAS_H, type Scene } from './canvas';
import { guestPos } from './guestArt';

/** A guest whose need falls below this thinks about it. */
export const THOUGHT_BELOW = 300;

/** A taxi waits at the curb while a party is arriving or leaving by the front door. */
export function drawTaxi(ctx: CanvasRenderingContext2D, s: Scene) {
  const w = s.world;
  const busy = w.guests.some((g) => g.floor === 0 && g.x >= PLACES.door - 2 && (g.state === 'arriving' || g.state === 'queue' || g.state === 'leaving'));
  if (!busy) return;
  const y = CANVAS_H - STREET + 30;
  const x = Math.min(CANVAS_W - 70, cx(PLACES.door) - 10);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillStyle = '#ffd23f';
  roundRect(ctx, x - 40, y - 26, 80, 20, 6);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, x - 24, y - 40, 46, 16, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfe6fb';
  ctx.fillRect(x - 20, y - 37, 18, 10);
  ctx.fillRect(x + 1, y - 37, 17, 10);
  ctx.fillStyle = INK;
  for (let i = 0; i < 6; i++) ctx.fillRect(x - 36 + i * 12, y - 18, 6, 4);
  circle(ctx, x - 24, y - 5, 7);
  circle(ctx, x + 24, y - 5, 7);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, x - 9, y - 50, 18, 9, 3);
  ctx.fill();
  ctx.stroke();
  label(ctx, 'TAXI', x, y - 42, INK, 7);
}

/** The events board by the front door: what's on now, or what's next. */
export function drawEventSign(ctx: CanvasRenderingContext2D, w: World) {
  const now = eventAt(w.tick);
  const next = nextEvent(w.tick);
  const top = floorTop(0);
  const x = cx(PLACES.door) - 4;
  ctx.fillStyle = now ? '#ffe9a8' : '#f7ecd5';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x - 30, top + 8, 56, 34, 5);
  ctx.fill();
  ctx.stroke();
  label(ctx, now ? 'NOW ON' : 'NEXT', x - 2, top + 20, now ? '#c0392b' : INK, 8);
  label(ctx, (now ?? next).name, x - 2, top + 31, INK, 8);
  if (!now) label(ctx, `${String(next.from).padStart(2, '0')}:00`, x - 2, top + 40, INK, 7);
}

const NEED_ICON: Record<Need, (ctx: CanvasRenderingContext2D, x: number, y: number) => void> = {
  hunger: (ctx, x, y) => {
    ctx.fillStyle = '#c98f5f';
    ellipse(ctx, x - 1, y - 1, 5, 4);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 3, y, 5, 2);
  },
  energy: (ctx, x, y) => {
    ctx.fillStyle = '#fff';
    roundRect(ctx, x - 7, y - 4, 13, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e05a5a';
    ctx.fillRect(x - 5, y - 2, 3, 4);
  },
  hygiene: (ctx, x, y) => {
    ctx.fillStyle = '#ff9ecf';
    roundRect(ctx, x - 6, y - 3, 12, 7, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dff6ff';
    circle(ctx, x + 5, y - 5, 2.5);
  },
  fun: (ctx, x, y) => {
    ctx.fillStyle = '#7fc8a9';
    circle(ctx, x, y, 5);
    ctx.stroke();
    line(ctx, x - 5, y, x + 5, y);
  },
  social: (ctx, x, y) => {
    ctx.fillStyle = '#e05a8a';
    ctx.beginPath();
    ctx.arc(x - 2.5, y - 1, 3, Math.PI, 0);
    ctx.arc(x + 2.5, y - 1, 3, Math.PI, 0);
    ctx.lineTo(x, y + 5);
    ctx.closePath();
    ctx.fill();
  },
};

/** Thought clouds over guests who badly need something and aren't already seeing to it. */
export function drawThoughts(ctx: CanvasRenderingContext2D, s: Scene) {
  for (const g of s.world.guests) {
    if (g.state === 'gone' || g.say || (g.busy && g.activity === 'sleep')) continue;
    const need = worstNeed(g);
    if (!need) continue;
    const at = guestPos(s, g);
    const y = at.y - (g.kid ? 50 : 64);
    const x = at.x + 14;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    circle(ctx, at.x + 6, y + 14, 2);
    ctx.stroke();
    circle(ctx, at.x + 9, y + 9, 3);
    ctx.stroke();
    ellipse(ctx, x, y, 11, 8);
    NEED_ICON[need](ctx, x, y);
  }
}

function worstNeed(g: Guest): Need | null {
  let worst: Need | null = null;
  for (const n of Object.keys(g.needs) as Need[]) if (g.needs[n] < THOUGHT_BELOW && (worst === null || g.needs[n] < g.needs[worst])) worst = n;
  return worst;
}

/** A room's window, showing today's weather (or the night sky). */
export function drawWindow(ctx: CanvasRenderingContext2D, x: number, y: number, weather: string, night: boolean, now: number, salt: number) {
  const W = 48;
  const H = 30;
  ctx.save();
  roundRect(ctx, x, y, W, H, 4);
  ctx.fillStyle = night ? '#2c3168' : weather === 'rainy' ? '#9fb3c8' : weather === 'snowy' ? '#dfe8f2' : weather === 'windy' ? '#b7d3e8' : '#bfe6fb';
  ctx.fill();
  ctx.clip();
  if (night) {
    ctx.fillStyle = '#fff8c9';
    circle(ctx, x + 36, y + 9, 5);
    ctx.fillStyle = '#2c3168';
    circle(ctx, x + 39, y + 7, 4);
  } else if (weather === 'sunny') {
    ctx.fillStyle = '#ffd23f';
    circle(ctx, x + 36, y + 10, 6);
  }
  if (weather === 'rainy') {
    ctx.strokeStyle = '#5b7a99';
    ctx.lineWidth = 1.2;
    const off = (now / 40 + salt * 7) % 10;
    for (let i = 0; i < 7; i++) line(ctx, x + 4 + i * 7, y + ((off + i * 4) % 30) - 4, x + 2 + i * 7, y + ((off + i * 4) % 30) + 2);
  } else if (weather === 'snowy') {
    ctx.fillStyle = '#ffffff';
    const off = (now / 90 + salt * 5) % 30;
    for (let i = 0; i < 8; i++) circle(ctx, x + 3 + i * 6, y + ((off + i * 9) % 32) - 2, 1.6);
  } else if (weather === 'windy') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    const off = (now / 30 + salt * 11) % 60;
    for (const row of [9, 20]) line(ctx, x - 10 + off, y + row, x + 4 + off, y + row);
    ctx.fillStyle = '#7fc8a9';
    circle(ctx, x + ((off * 1.3) % 52) - 2, y + 14, 2.5);
  }
  ctx.restore();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, W, H, 4);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  line(ctx, x + W / 2, y, x + W / 2, y + H);
}

/** At night a room goes dark once everyone in it is asleep; a reader gets a lamp. */
export function drawRoomLights(ctx: CanvasRenderingContext2D, w: World, roomIndex: number, x: number, top: number, height: number, night: boolean) {
  if (!night) return;
  const room = w.rooms[roomIndex];
  const here = room.party === null ? [] : w.parties[room.party].members.map((id) => w.guests[id]).filter((g) => g.state === 'inRoom');
  const awake = here.filter((g) => !(g.busy && g.activity === 'sleep'));
  if (awake.length > 0 && here.length > 0) {
    const reading = awake.some((g) => g.busy && g.activity === 'read');
    if (reading) {
      const glow = ctx.createRadialGradient(x + 52, top + height - 40, 2, x + 52, top + height - 40, 40);
      glow.addColorStop(0, 'rgba(255,230,140,0.55)');
      glow.addColorStop(1, 'rgba(255,230,140,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x, top, 5 * CELL, height);
    }
    return;
  }
  ctx.fillStyle = here.length > 0 ? 'rgba(20,24,64,0.38)' : 'rgba(20,24,64,0.22)';
  ctx.fillRect(x + 3, top + 6, 5 * CELL - 6, height - 6);
}


/** The guest lift car, at the floor of whoever is riding it, or resting in the lobby. */
export function drawGuestLift(ctx: CanvasRenderingContext2D, s: Scene) {
  const riders = s.world.guests.filter((g) => g.state !== 'gone' && g.x === LIFT_X && (g.lift > 0 || ['toRoom', 'leaving', 'outing'].includes(g.state)));
  const y = riders.length ? Math.min(...riders.map((g) => guestPos(s, g).y)) : floorLine(0);
  const x = LIFT_X * CELL + 1;
  ctx.fillStyle = riders.length ? 'rgba(255,233,168,0.9)' : 'rgba(255,255,255,0.5)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y - 64, CELL - 2, 64, 4);
  ctx.fill();
  ctx.stroke();
  line(ctx, x + (CELL - 2) / 2, y - 64, x + (CELL - 2) / 2, y - 70 - (riders.length ? 0 : 4));
  const arrived = s.world.guests.some((g) => g.state !== 'gone' && g.x === LIFT_X && g.lift === 0 && s.before?.guests[g.id] && s.before.guests[g.id].floor !== g.floor);
  if (arrived) label(ctx, 'ding!', x + CELL / 2, y - 74, '#7a4f7f', 10);
}

/** Potted plants by the front door and the cafe. */
export function drawPlants(ctx: CanvasRenderingContext2D) {
  const y = floorLine(0);
  for (const x of [cx(PLACES.door) + 12, cx(18) + 12]) {
    ctx.fillStyle = '#c98f5f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    roundRect(ctx, x - 8, y - 14, 16, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5a9e4b';
    for (const [dx, dy, r] of [
      [0, -26, 9],
      [-7, -20, 6],
      [7, -20, 6],
    ])
      ellipse(ctx, x + dx, y + dy, r * 0.7, r);
  }
}

/** Guests out and about on the lobby floor carry umbrellas when it rains; snow settles on hats. */
export function drawWeatherGear(ctx: CanvasRenderingContext2D, s: Scene) {
  const weather = s.world.weather;
  if (weather !== 'rainy' && weather !== 'snowy') return;
  for (const g of s.world.guests) {
    if (g.floor !== 0 || (g.state !== 'arriving' && g.state !== 'queue' && g.state !== 'leaving')) continue;
    const at = guestPos(s, g);
    const top = at.y - (g.kid ? 42 : 56);
    if (weather === 'rainy') {
      ctx.fillStyle = ['#e05a5a', '#3fb6b2', '#f2c14e', '#a983d8'][g.id % 4];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(at.x, top, 14, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      line(ctx, at.x, top, at.x, top + 18);
    } else {
      ctx.fillStyle = '#ffffff';
      ellipse(ctx, at.x, top + 12, 7, 3, false);
    }
  }
}

/** The receptionist behind the front desk, who bows while checking someone in. */
export function drawReceptionist(ctx: CanvasRenderingContext2D, s: Scene) {
  const x = cx(PLACES.desk) - 4;
  const y = floorLine(0) - 34;
  const busy = s.world.tick < s.world.deskBusyUntil;
  const bow = busy ? Math.abs(Math.sin(s.now / 250)) * 4 : 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillStyle = '#e9edf2';
  roundRect(ctx, x - 11, y - 24 + bow, 22, 18, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#25303f';
  roundRect(ctx, x - 8, y - 21 + bow, 16, 11, 4);
  ctx.fill();
  ctx.fillStyle = '#7cf07c';
  circle(ctx, x - 3, y - 16 + bow, 1.5);
  circle(ctx, x + 3, y - 16 + bow, 1.5);
  ctx.fillStyle = '#8c5a7a';
  ctx.fillRect(x - 9, y - 30 + bow, 18, 5);
  if (busy) label(ctx, 'Welcome!', x, y - 36, '#fff', 9);
}
