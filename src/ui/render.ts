// Draws the hotel as a cutaway: the roof sign on top, five guest floors, the lobby floor, the
// street. Everything is drawn in code on one canvas; positions come from the world, eased
// between the last tick and this one so robots glide instead of hopping.

import { waitsOn } from '../sim/detect';
import { clockOf, CORRIDOR, FLOORS, LIFT_X, PLACES, SHAFT_X, CAR_TICKS } from '../sim/hotel';
import type { Mood, Robot, Room, ThingId, World } from '../sim/types';
import { bubble, CANVAS_H, CANVAS_W, CELL, circle, cx, ease, FLOOR_H, floorLine, floorTop, INK, label, ROOF, roundRect, SLAB, STREET, type Before, type Scene } from './canvas';
import { drawGuestBubbles, drawGuests, drawLobbyDecor, drawRoomStock, guestPos, moodColor } from './guestArt';
import { antennaLean, drawClouds, drawLandingDoors, drawSkyGradient, drawTraffic, wheel } from './ambience';
import { chatterFor } from './chatter';
import { drawEventSign, drawGuestLift, drawPlants, drawReceptionist, drawRoomLights, drawTaxi, drawThoughts, drawWeatherGear, drawWindow } from './lobbyArt';

export { CANVAS_H, CANVAS_W, floorLine, type Before, type Scene } from './canvas';

const ROLE_COLOR: Record<string, string> = {
  bellhop: '#e05a5a',
  launderbot: '#3fb6b2',
  housekeeper: '#a983d8',
  runner: '#f29a38',
};
const ROOM_PAPER = ['#fde2e4', '#e2ece9', '#fff1c1', '#dfe7fd', '#f0e1f7'];

export function snapshot(w: World): Before {
  return {
    robots: w.robots.map((r) => ({ floor: r.floor, x: r.x })),
    guests: w.guests.map((g) => ({ floor: g.floor, x: g.x })),
    car: carPos(w),
  };
}

function carPos(w: World): number {
  return w.car.floor + (w.car.dir * w.car.timer) / CAR_TICKS;
}

/** Screen position of a robot's feet. */
export function robotPos(s: Scene, r: Robot): { x: number; y: number } {
  const b = s.before?.robots[r.id];
  const x = b ? ease(b.x, r.x, s.t) : r.x;
  if (r.riding || (b && b.floor !== r.floor)) {
    const car = ease(s.before?.car ?? carPos(s.world), carPos(s.world), s.t);
    return { x: cx(x), y: floorLine(0) - car * FLOOR_H };
  }
  return { x: cx(x) + crowdOffset(s.world, r), y: floorLine(r.floor) };
}

/** Robots sharing a cell outside the corridor stand a little apart so all of them show. */
function crowdOffset(w: World, r: Robot): number {
  const same = w.robots.filter((o) => o.floor === r.floor && o.x === r.x && !o.riding);
  if (same.length < 2) return 0;
  return (same.indexOf(r) - (same.length - 1) / 2) * 30;
}

export function draw(ctx: CanvasRenderingContext2D, s: Scene) {
  const w = s.world;
  const { hour } = clockOf(w.tick);
  const night = hour >= 21 || hour < 6;
  drawSky(ctx, w.tick, s.now);
  for (let f = FLOORS - 1; f >= 1; f--) drawGuestFloor(ctx, w, f, night, s.now);
  drawLobby(ctx, w);
  drawShafts(ctx, s);
  for (const room of w.rooms) drawRoomSigns(ctx, w, room);
  drawLobbyDecor(ctx, w);
  drawEventSign(ctx, w);
  drawPlants(ctx);
  drawReceptionist(ctx, s);
  drawTaxi(ctx, s);
  drawThings(ctx, s);
  drawGuestLift(ctx, s);
  drawGuests(ctx, s);
  drawLights(ctx, w, night);
  drawSelectedRoom(ctx, s);
  drawWeatherGear(ctx, s);
  drawThoughts(ctx, s);
  drawWaits(ctx, s);
  for (const r of w.robots) drawRobot(ctx, s, r);
  // Speech bubbles; robots standing close together stack theirs so every line stays readable.
  const placed: { x: number; y: number }[] = [];
  for (const r of w.robots) {
    const muttered = r.say ? null : chatterFor(w, r);
    if (!r.say && !muttered) continue;
    const at = robotPos(s, r);
    const lift = placed.filter((p) => p.y === at.y && Math.abs(p.x - at.x) < 90).length;
    placed.push(at);
    const fill = r.say ? (r.mood === 'angry' ? '#ffd6d6' : '#fff') : '#eef3fb';
    bubble(ctx, { x: at.x, y: at.y - lift * 24 }, r.say?.text ?? muttered!, fill, 98, r.say ? 11 : 10);
  }
  drawGuestBubbles(ctx, s);
}

function drawSky(ctx: CanvasRenderingContext2D, tick: number, now: number) {
  drawSkyGradient(ctx, tick);
  drawClouds(ctx, tick, now);
  // Roof and sign.
  ctx.fillStyle = '#7a4f7f';
  roundRect(ctx, 20, ROOF - 30, CANVAS_W - 40, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, CANVAS_W / 2 - 170, 10, 340, 52, 14);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DEADLOCK INN', CANVAS_W / 2, 46);
  ctx.font = 'italic 13px "Trebuchet MS", sans-serif';
  ctx.fillText('after you!', CANVAS_W / 2 + 130, 74);
  // Street.
  ctx.fillStyle = '#8a8f98';
  ctx.fillRect(0, CANVAS_H - STREET, CANVAS_W, STREET);
  ctx.fillStyle = '#b9bec6';
  ctx.fillRect(0, CANVAS_H - STREET, CANVAS_W, 8);
  drawTraffic(ctx, now);
}

function drawGuestFloor(ctx: CanvasRenderingContext2D, w: World, f: number, night: boolean, now: number) {
  const top = floorTop(f);
  ctx.fillStyle = '#efe4d2';
  ctx.fillRect(0, top, CANVAS_W, FLOOR_H);
  for (const room of w.rooms.filter((r) => r.floor === f)) drawRoom(ctx, w, room, top, night, now);
  slab(ctx, top);
}

function slab(ctx: CanvasRenderingContext2D, top: number) {
  ctx.fillStyle = '#8c6d5a';
  ctx.fillRect(0, top + FLOOR_H - SLAB, CANVAS_W, SLAB);
  ctx.fillStyle = '#a7856f';
  ctx.fillRect(0, top + FLOOR_H - SLAB, CANVAS_W, 3);
}

function drawRoom(ctx: CanvasRenderingContext2D, w: World, room: Room, top: number, night: boolean, now: number) {
  const x = room.x0 * CELL;
  const width = 5 * CELL;
  const floorY = top + FLOOR_H - SLAB;
  const inRoom = room.party !== null ? w.parties[room.party].members.map((id) => w.guests[id]).filter((g) => g.busy) : [];
  const doing = (id: string) => inRoom.some((g) => g.activity === id);
  ctx.fillStyle = ROOM_PAPER[room.index % ROOM_PAPER.length];
  ctx.fillRect(x + 3, top + 6, width - 6, FLOOR_H - SLAB - 6);
  // Wallpaper dots.
  ctx.fillStyle = 'rgba(59,47,74,0.07)';
  for (let i = 0; i < 18; i++) ctx.fillRect(x + 10 + (i % 6) * 28, top + 16 + Math.floor(i / 6) * 22, 4, 4);
  ctx.fillStyle = '#c9b49d';
  ctx.fillRect(x, top, 3, FLOOR_H - SLAB);
  ctx.fillRect(x + width - 3, top, 3, FLOOR_H - SLAB);
  drawWindow(ctx, x + 64, top + 18, w.weather, night, now, room.index);
  // Bed.
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, x + 6, floorY - 22, 44, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#7fa7d9';
  roundRect(ctx, x + 20, floorY - 24, 30, 14, 5);
  ctx.fill();
  ctx.fillStyle = '#8c6d5a';
  ctx.fillRect(x + 6, floorY - 34, 6, 34);
  // TV.
  ctx.fillStyle = '#3d3d4d';
  roundRect(ctx, x + 2 * CELL + 6, floorY - 54, 26, 18, 3);
  ctx.fill();
  if (doing('tv')) {
    ctx.fillStyle = '#9cf0ff';
    ctx.fillRect(x + 2 * CELL + 9, floorY - 51, 20, 12);
  }
  ctx.fillStyle = '#8c6d5a';
  ctx.fillRect(x + 2 * CELL + 16, floorY - 36, 6, 36);
  // Snack table and bathtub.
  ctx.fillStyle = '#c98f5f';
  ctx.fillRect(x + 3 * CELL + 6, floorY - 18, 24, 4);
  ctx.fillRect(x + 3 * CELL + 16, floorY - 18, 4, 18);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, x + 4 * CELL - 2, floorY - 20, 34, 20, 8);
  ctx.fill();
  ctx.strokeStyle = '#a7c6d9';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Armchair.
  ctx.fillStyle = '#c0607a';
  roundRect(ctx, x + CELL + 16, floorY - 22, 22, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#a84d66';
  ctx.fillRect(x + CELL + 16, floorY - 30, 22, 10);
  drawRoomStock(ctx, room, top);
  if (room.state === 'dirty') {
    ctx.fillStyle = 'rgba(120,100,80,0.35)';
    for (let i = 0; i < 6; i++) circle(ctx, x + 20 + i * 27, floorY - 6 - (i % 2) * 6, 6);
  }
}

function drawLights(ctx: CanvasRenderingContext2D, w: World, night: boolean) {
  for (const room of w.rooms) drawRoomLights(ctx, w, room.index, room.x0 * CELL, floorTop(room.floor), FLOOR_H - SLAB, night);
}

function drawRoomSigns(ctx: CanvasRenderingContext2D, w: World, room: Room) {
  const top = floorTop(room.floor);
  const x = room.x0 * CELL + 5 * CELL - 46;
  const party = room.party !== null ? w.parties[room.party] : null;
  const moods = party ? party.members.map((id) => w.guests[id]).filter((g) => g.state !== 'gone').map((g) => g.mood) : [];
  const mood = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : -1;
  ctx.fillStyle = room.state === 'dirty' ? '#d9c7b0' : mood >= 0 ? moodColor(mood) : '#ffffff';
  roundRect(ctx, x, top + 10, 40, 18, 5);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(room.number), x + 20, top + 23);
}

function drawLobby(ctx: CanvasRenderingContext2D, w: World) {
  const top = floorTop(0);
  const y = floorLine(0);
  ctx.fillStyle = '#e9dccb';
  ctx.fillRect(0, top, CANVAS_W, FLOOR_H);
  // Back of house is tiled, the lobby carpeted.
  ctx.fillStyle = '#dfe7ea';
  ctx.fillRect(3 * CELL, top + 4, 10 * CELL, FLOOR_H - SLAB - 4);
  ctx.fillStyle = '#f6e3c6';
  ctx.fillRect(19 * CELL, top + 4, 10 * CELL, FLOOR_H - SLAB - 4);
  // Service corridor: dark, narrow, striped.
  const c0 = CORRIDOR.from * CELL;
  const cw = (CORRIDOR.to - CORRIDOR.from + 1) * CELL;
  ctx.fillStyle = '#5b5470';
  ctx.fillRect(c0, top + 4, cw, FLOOR_H - SLAB - 4);
  ctx.fillStyle = '#6c6484';
  ctx.fillRect(c0, top + 4, cw, 52);
  for (let i = 0; i < cw; i += 18) {
    ctx.fillStyle = i % 36 ? '#ffd23f' : INK;
    ctx.fillRect(c0 + i, y - 4, 18, 4);
  }
  label(ctx, 'SERVICE CORRIDOR', c0 + cw / 2, top + 26, '#fff');
  label(ctx, 'one bot wide!', c0 + cw / 2, top + 42, '#ffd23f');
  for (let x = CORRIDOR.from; x <= CORRIDOR.to + 1; x++) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x * CELL, top + 60, 1, FLOOR_H - SLAB - 60);
  }
  // Laundry machine.
  const lx = cx(PLACES.laundry);
  ctx.fillStyle = '#f4f7f8';
  roundRect(ctx, lx - 24, y - 52, 48, 52, 6);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8fd0f0';
  circle(ctx, lx, y - 24, 14);
  label(ctx, 'Laundry', lx, top + 22, INK);
  // Supply closet shelves.
  ctx.fillStyle = '#c69c6d';
  ctx.fillRect(6 * CELL - 14, y - 64, 3 * CELL + 28, 6);
  label(ctx, 'Supply closet', cx(7), top + 22, INK);
  // Kitchen.
  const kx = cx(PLACES.kitchen);
  ctx.fillStyle = '#d9dee3';
  ctx.fillRect(9 * CELL + 4, y - 38, 3 * CELL - 8, 38);
  ctx.fillStyle = '#404552';
  for (let i = 0; i < 3; i++) circle(ctx, 9 * CELL + 22 + i * 34, y - 40, 7);
  label(ctx, 'Kitchen', kx - CELL, top + 22, INK);
  label(ctx, 'Cafe', cx(PLACES.cafe) - CELL / 2, top + 22, INK);
  // Front desk and bell.
  const dx = cx(PLACES.desk);
  ctx.fillStyle = '#8c5a7a';
  roundRect(ctx, dx - 30, y - 34, 60, 34, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  circle(ctx, dx + 16, y - 38, 5);
  label(ctx, 'Front desk', dx, top + 22, INK);
  // Job board.
  const bx = cx(PLACES.board);
  ctx.fillStyle = '#7a5130';
  ctx.fillRect(bx - 26, top + 34, 52, 44);
  ctx.fillStyle = '#f7ecd5';
  ctx.fillRect(bx - 22, top + 38, 44, 36);
  const open = w.jobs.filter((j) => !j.done && j.posted <= w.tick);
  for (let i = 0; i < Math.min(open.length, 12); i++) {
    ctx.fillStyle = open[i].claimedBy === null ? '#ff9b9b' : '#9bd99b';
    ctx.fillRect(bx - 19 + (i % 4) * 10, top + 41 + Math.floor(i / 4) * 10, 8, 8);
  }
  label(ctx, `Jobs: ${open.length}`, bx, top + 92, INK);
  // Front door.
  ctx.fillStyle = '#6aa7c9';
  ctx.fillRect(cx(PLACES.door) - 16, y - 60, 32, 60);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx(PLACES.door) - 16, y - 60, 32, 60);
  slab(ctx, top);
}

function drawShafts(ctx: CanvasRenderingContext2D, s: Scene) {
  const w = s.world;
  const shaftTop = floorTop(FLOORS - 1);
  const shaftH = FLOORS * FLOOR_H;
  // Service elevator.
  ctx.fillStyle = '#4d4763';
  ctx.fillRect(SHAFT_X * CELL - CELL / 2 - 4, shaftTop, CELL * 2 + 8, shaftH);
  ctx.strokeStyle = '#8a84a6';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx(SHAFT_X), shaftTop);
  ctx.lineTo(cx(SHAFT_X), shaftTop + shaftH);
  ctx.stroke();
  for (let f = 0; f < FLOORS; f++) {
    label(ctx, f === 0 ? 'L' : String(f), cx(SHAFT_X), floorTop(f) + 18, '#c8c3dd');
    // Landing at each floor, so a robot waiting at the elevator door stands on something.
    ctx.fillStyle = '#8c6d5a';
    ctx.fillRect(SHAFT_X * CELL - CELL / 2 - 4, floorLine(f), CELL * 2 + 8, 6);
  }
  const car = ease(s.before?.car ?? carPos(w), carPos(w), s.t);
  const cy = floorLine(0) - car * FLOOR_H;
  const held = w.things.elevator.holder !== null;
  ctx.fillStyle = held ? '#ffd9a8' : '#e8e4f4';
  roundRect(ctx, cx(SHAFT_X) - 26, cy - 72, 52, 72, 5);
  ctx.fill();
  ctx.strokeStyle = held ? '#e0703c' : INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  label(ctx, held ? w.robots[w.things.elevator.holder!].name : 'free', cx(SHAFT_X), cy - 60, INK, 10);
  drawLandingDoors(ctx, w, car);
  // Guest lift.
  ctx.fillStyle = '#d4b483';
  ctx.fillRect(LIFT_X * CELL - 2, shaftTop, CELL + 2, shaftH);
  label(ctx, 'guest', cx(LIFT_X), shaftTop + 18, INK, 9);
  label(ctx, 'lift', cx(LIFT_X), shaftTop + 30, INK, 9);
}

function drawThings(ctx: CanvasRenderingContext2D, s: Scene) {
  const w = s.world;
  for (const id of ['cart', 'linen', 'soap', 'mop'] as ThingId[]) {
    const t = w.things[id];
    if (t.carriedBy !== null) continue;
    const onShelf = id !== 'mop' && id !== 'cart' && t.floor === 0 && t.x >= 6 && t.x <= 8;
    drawThing(ctx, id, cx(t.x), floorLine(t.floor) - (onShelf ? 64 : 0), t.holder !== null);
  }
}

function drawThing(ctx: CanvasRenderingContext2D, id: ThingId, x: number, y: number, reserved: boolean) {
  ctx.save();
  if (reserved) ctx.globalAlpha = 0.85;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  if (id === 'cart') {
    ctx.fillStyle = '#d4a017';
    ctx.fillRect(x - 15, y - 20, 30, 12);
    ctx.strokeRect(x - 15, y - 20, 30, 12);
    ctx.beginPath();
    ctx.moveTo(x + 15, y - 20);
    ctx.lineTo(x + 18, y - 32);
    ctx.stroke();
    ctx.fillStyle = INK;
    circle(ctx, x - 9, y - 4, 4);
    circle(ctx, x + 9, y - 4, 4);
  } else if (id === 'linen') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      roundRect(ctx, x - 11, y - 8 - i * 7, 22, 7, 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (id === 'soap') {
    ctx.fillStyle = '#ff9ecf';
    roundRect(ctx, x - 10, y - 14, 20, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dff6ff';
    circle(ctx, x + 8, y - 18, 4);
  } else if (id === 'mop') {
    ctx.fillStyle = '#5aa0d6';
    ctx.fillRect(x - 9, y - 14, 18, 14);
    ctx.strokeRect(x - 9, y - 14, 18, 14);
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 6, y - 56);
    ctx.stroke();
  }
  ctx.restore();
}

/** Dashed arrows from each waiting robot to the robot it waits on. Red when it's a cycle. */
function drawWaits(ctx: CanvasRenderingContext2D, s: Scene) {
  const w = s.world;
  const inCycle = new Set(w.cycles.flat());
  for (const r of w.robots) {
    const other = waitsOn(w, r);
    if (!other) continue;
    const a = robotPos(s, r);
    const b = robotPos(s, other);
    const red = inCycle.has(r.id) && inCycle.has(other.id);
    ctx.save();
    ctx.strokeStyle = red ? '#e0303c' : '#f29a38';
    ctx.lineWidth = red ? 4 : 2;
    ctx.setLineDash([8, 6]);
    const midY = Math.min(a.y, b.y) - 70 - (red ? 10 : 0);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 40);
    ctx.quadraticCurveTo((a.x + b.x) / 2, midY - Math.abs(a.y - b.y) * 0.15, b.x, b.y - 44);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle;
    circle(ctx, b.x, b.y - 44, red ? 6 : 4);
    ctx.restore();
  }
}

function drawRobot(ctx: CanvasRenderingContext2D, s: Scene, r: Robot) {
  const w = s.world;
  const { x, y } = robotPos(s, r);
  const color = ROLE_COLOR[r.role] ?? '#999';
  const bob = r.moveTo !== null || r.riding ? Math.sin((w.tick + s.t) * Math.PI) * 2 : 0;
  const shake = r.mood === 'angry' ? Math.sin(s.now / 40) * 1.5 : 0;
  const bx = x + shake;
  const by = y - bob;
  // Shadow, wheels, body.
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(x, y - 1, 15, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const roll = x / 5;
  wheel(ctx, bx - 8, by - 4, 4, roll);
  wheel(ctx, bx + 8, by - 4, 4, roll);
  ctx.fillStyle = color;
  roundRect(ctx, bx - 14, by - 30, 28, 24, 8);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Head with LED face.
  ctx.fillStyle = '#e9edf2';
  roundRect(ctx, bx - 15, by - 54, 30, 24, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#25303f';
  roundRect(ctx, bx - 11, by - 50, 22, 16, 5);
  ctx.fill();
  face(ctx, bx, by - 42, r.mood, r.dir);
  // Antenna light: blinks while it waits.
  const lean = antennaLean(r.id, r.moveTo !== null || r.riding, r.mood === 'angry', s.now);
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(bx, by - 54);
  ctx.quadraticCurveTo(bx + lean / 2, by - 58, bx + lean, by - 62);
  ctx.stroke();
  const blink = r.waitingOn && Math.floor(s.now / 300) % 2 === 0;
  ctx.fillStyle = r.mood === 'angry' ? '#ff4d4d' : blink ? '#ffd23f' : '#7cf07c';
  circle(ctx, bx + lean, by - 64, 4);
  // Role hat bits.
  if (r.role === 'bellhop') {
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(bx - 9, by - 60, 18, 6);
  }
  if (r.priority > 1) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VIP', bx, by - 16);
  }
  // What it carries.
  let ox = r.dir > 0 ? 20 : -20;
  for (const id of r.holding) {
    if (id === 'elevator' || w.things[id].carriedBy !== r.id) continue;
    drawThing(ctx, id, bx + ox, by - (id === 'cart' || id === 'mop' ? 0 : 20), false);
    ox += r.dir > 0 ? 16 : -16;
  }
  if (r.cargo !== null) cargoIcon(ctx, w.jobs[r.cargo].kind, bx, by - 30);
  if (r.holding.includes('elevator')) {
    ctx.fillStyle = '#e0703c';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LIFT', bx, by - 20);
  }
  // Name tag and selection ring.
  label(ctx, r.name, bx, y + 10, '#fff', 10);
  if (s.selected?.kind === 'robot' && s.selected.id === r.id) {
    ctx.strokeStyle = '#2f80ed';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y - 30, 26, 40, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function face(ctx: CanvasRenderingContext2D, x: number, y: number, mood: Mood, dir: number) {
  ctx.strokeStyle = mood === 'angry' ? '#ff6b6b' : '#7cf07c';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2;
  const look = dir * 1.5;
  const eyes = (shape: 'dot' | 'line' | 'x' | 'swirl' | 'happy') => {
    for (const ex of [-5, 5]) {
      const px = x + ex + look;
      ctx.beginPath();
      if (shape === 'dot') ctx.arc(px, y - 3, 1.8, 0, Math.PI * 2), ctx.fill();
      if (shape === 'line') ctx.moveTo(px - 2.5, y - 3), ctx.lineTo(px + 2.5, y - 3), ctx.stroke();
      if (shape === 'happy') ctx.arc(px, y - 2, 2.5, Math.PI, 0), ctx.stroke();
      if (shape === 'x') ctx.moveTo(px - 2, y - 5), ctx.lineTo(px + 2, y - 1), ctx.moveTo(px + 2, y - 5), ctx.lineTo(px - 2, y - 1), ctx.stroke();
      if (shape === 'swirl') ctx.arc(px, y - 3, 2.5, 0, Math.PI * 1.6), ctx.stroke();
    }
  };
  const mouth = (kind: 'smile' | 'flat' | 'frown' | 'o' | 'wavy') => {
    ctx.beginPath();
    if (kind === 'smile') ctx.arc(x + look, y + 1, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    if (kind === 'flat') ctx.moveTo(x - 3 + look, y + 4), ctx.lineTo(x + 3 + look, y + 4);
    if (kind === 'frown') ctx.arc(x + look, y + 8, 4, 1.15 * Math.PI, 1.85 * Math.PI);
    if (kind === 'o') ctx.arc(x + look, y + 4, 2, 0, Math.PI * 2);
    if (kind === 'wavy') ctx.moveTo(x - 4, y + 4), ctx.lineTo(x - 2, y + 2), ctx.lineTo(x, y + 4), ctx.lineTo(x + 2, y + 2), ctx.lineTo(x + 4, y + 4);
    ctx.stroke();
  };
  switch (mood) {
    case 'happy':
      eyes('dot'), mouth('smile');
      break;
    case 'proud':
      eyes('happy'), mouth('smile');
      break;
    case 'idle':
      eyes('line'), mouth('flat');
      break;
    case 'waiting':
      eyes('dot'), mouth('flat');
      break;
    case 'worried':
      eyes('dot'), mouth('wavy');
      break;
    case 'angry':
      eyes('x'), mouth('frown');
      break;
    case 'dizzy':
      eyes('swirl'), mouth('o');
      break;
    case 'sad':
      eyes('line'), mouth('frown');
      break;
  }
}

function cargoIcon(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  if (kind === 'luggage') {
    ctx.fillStyle = '#8e5bd1';
    roundRect(ctx, x - 9, y - 40, 18, 13, 3);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'towels') {
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x - 9, y - 38, 18, 10, 3);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'roomService') {
    ctx.fillStyle = '#d9dee3';
    ctx.beginPath();
    ctx.arc(x, y - 30, 9, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'laundry') {
    ctx.fillStyle = '#c9b49d';
    circle(ctx, x, y - 34, 8);
    ctx.stroke();
  }
}

/** The robot or guest under a click, if any. */
export function pick(s: Scene, px: number, py: number): Scene['selected'] {
  let best: Scene['selected'] = null;
  let bestD = 30 * 30;
  for (const r of s.world.robots) {
    const p = robotPos(s, r);
    const d = (p.x - px) ** 2 + (p.y - 30 - py) ** 2;
    if (d < bestD) (bestD = d), (best = { kind: 'robot', id: r.id });
  }
  for (const g of s.world.guests) {
    if (g.state === 'gone') continue;
    const p = guestPos(s, g);
    const d = (p.x - px) ** 2 + (p.y - 24 - py) ** 2;
    if (d < bestD) (bestD = d), (best = { kind: 'guest', id: g.id });
  }
  return best ?? roomAt(s.world, px, py);
}

/** The guest room under a point, if any. */
export function roomAt(w: World, px: number, py: number): Scene['selected'] {
  const cell = Math.floor(px / CELL);
  for (const room of w.rooms) {
    const top = floorTop(room.floor);
    if (py >= top && py < top + FLOOR_H && cell >= room.x0 && cell < room.x0 + 5) return { kind: 'room', id: room.index };
  }
  return null;
}

function drawSelectedRoom(ctx: CanvasRenderingContext2D, s: Scene) {
  if (s.selected?.kind !== 'room') return;
  const room = s.world.rooms[s.selected.id];
  ctx.strokeStyle = '#2f80ed';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 6]);
  roundRect(ctx, room.x0 * CELL + 2, floorTop(room.floor) + 3, 5 * CELL - 4, FLOOR_H - SLAB - 3, 6);
  ctx.stroke();
  ctx.setLineDash([]);
}
