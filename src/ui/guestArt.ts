// Guests on canvas: twelve species, kids at two-thirds size, poses for whatever they are doing
// (sitting, lying in bed, soaking in the tub, stretching on a yoga mat), the props that go with
// it, and a face that shows how they feel. Also the guest-side furniture: the lobby piano, cafe
// tables, the check-in queue, luggage waiting for a bellhop, and each room's towels and minibar.

import { JOBS, LIFT_X, PLACES } from '../sim/hotel';
import { ACTIVITIES, LOBBY_SPOT, moodWord, type Activity, type MoodWord, type Pose } from '../sim/life';
import type { Guest, Room, World } from '../sim/types';
import { bubble, CELL, circle, cx, ease, ellipse, FLOOR_H, floorLine, INK, label, line, roundRect, tri, type Scene } from './canvas';

interface Look {
  body: string;
  belly: string | null;
  accent: string;
}

export const LOOKS: Record<string, Look> = {
  duck: { body: '#ffe27a', belly: null, accent: '#f29a38' },
  bunny: { body: '#f4f0ec', belly: '#ffffff', accent: '#f7b3c2' },
  bear: { body: '#b58257', belly: '#d9b08c', accent: '#6b4a32' },
  cat: { body: '#9aa3b5', belly: '#d7dbe4', accent: '#f7b3c2' },
  frog: { body: '#8fd47c', belly: '#d8f0b8', accent: '#5a9e4b' },
  owl: { body: '#c49a6c', belly: '#ecd9b8', accent: '#f2c14e' },
  pig: { body: '#f7b3c2', belly: null, accent: '#f08aa3' },
  fox: { body: '#f08c4a', belly: '#fff4e6', accent: '#3b2f4a' },
  raccoon: { body: '#9a9aa6', belly: '#d7d7de', accent: '#4a4a57' },
  hedgehog: { body: '#e8c9a0', belly: '#f6e6cf', accent: '#8a6447' },
  sloth: { body: '#b9a487', belly: '#d9cbb4', accent: '#6e5a45' },
  penguin: { body: '#3f4a5c', belly: '#ffffff', accent: '#f29a38' },
};

/** Where a guest stands while doing something, nudged so they sit in front of furniture. */
const NUDGE: Partial<Record<string, { dx: number; face?: number }>> = {
  tv: { dx: 14, face: -1 },
  read: { dx: 2, face: 1 },
  gaze: { dx: -4, face: -1 },
  snack: { dx: -10, face: 1 },
  eat: { dx: -10, face: 1 },
  postcard: { dx: -10, face: 1 },
  bath: { dx: 2 },
  piano: { dx: 10, face: -1 },
  cafe: { dx: 0 },
  phone: { dx: 4 },
};

export function guestPos(s: Scene, g: Guest): { x: number; y: number } {
  const b = s.before?.guests[g.id];
  const x = b ? ease(b.x, g.x, s.t) : g.x;
  const y = b ? ease(floorLine(b.floor), floorLine(g.floor), s.t, FLOOR_H * 1.5) : floorLine(g.floor);
  const nudge = g.busy ? (NUDGE[g.activity]?.dx ?? 0) : 0;
  return { x: cx(x) + nudge + crowdOffset(s.world, g), y };
}

/** Guests sharing a cell stand a little apart, so families and queues read as people. */
function crowdOffset(w: World, g: Guest): number {
  if (g.busy && ACTIVITIES[g.activity]?.place === 'room') return 0;
  const same = w.guests.filter((o) => o.state !== 'gone' && o.floor === g.floor && o.x === g.x);
  if (same.length < 2) return 0;
  return (same.indexOf(g) - (same.length - 1) / 2) * 13;
}

function poseOf(g: Guest): Pose {
  if (!g.busy) return g.state === 'queue' || g.state === 'checkin' ? 'stand' : 'walk';
  return ACTIVITIES[g.activity]?.pose ?? 'stand';
}

export function drawGuests(ctx: CanvasRenderingContext2D, s: Scene) {
  const here = s.world.guests.filter((g) => g.state !== 'gone');
  // Grown-ups behind, kids in front.
  for (const g of here.filter((h) => !h.kid)) drawGuest(ctx, s, g);
  for (const g of here.filter((h) => h.kid)) drawGuest(ctx, s, g);
}

export function drawGuestBubbles(ctx: CanvasRenderingContext2D, s: Scene) {
  // Guests standing close together (a queue, a family) stack their bubbles so each stays readable.
  const placed: { x: number; y: number }[] = [];
  for (const g of s.world.guests) {
    if (g.state === 'gone' || !g.say) continue;
    const at = guestPos(s, g);
    const above = placed.filter((p) => Math.abs(p.y - at.y) < 4 && Math.abs(p.x - at.x) < 110).length;
    placed.push(at);
    const rise = (g.kid ? 58 : 72) + above * 20;
    bubble(ctx, at, g.say.text, moodWord(g.mood) === 'furious' ? '#ffd6d6' : '#fff6d6', rise, 10);
  }
}

function drawGuest(ctx: CanvasRenderingContext2D, s: Scene, g: Guest) {
  const { x, y } = guestPos(s, g);
  const pose = poseOf(g);
  const k = g.kid ? 0.68 : 1;
  const face = pose === 'lie' ? 1 : g.busy ? (NUDGE[g.activity]?.face ?? g.dir) : g.dir;
  const act = g.busy ? ACTIVITIES[g.activity] : null;
  const look = LOOKS[g.species] ?? LOOKS.bunny;
  const mood = moodWord(g.mood);
  const asleep = pose === 'lie';
  const step = pose === 'walk' ? Math.abs(Math.sin(s.now / 120 + g.id)) * 2 : 0;
  ctx.save();
  if (act) drawPropBehind(ctx, act, x, y, k);
  ctx.translate(x, y - step);
  if (pose === 'lie') {
    // Head on the pillow at the left of the bed, feet toward the foot of the bed.
    ctx.translate(30, -18);
    ctx.rotate(-Math.PI / 2);
  } else if (pose === 'stretch') {
    ctx.rotate(Math.sin(s.now / 600 + g.id) * 0.25);
  } else if (pose === 'soak') {
    ctx.beginPath();
    ctx.rect(-30, -80, 60, 64);
    ctx.clip();
    ctx.translate(0, 8);
  }
  ctx.scale(k * face, k);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2 / k;
  figure(ctx, g.species, look, pose, mood, asleep, s.now + g.id * 97);
  ctx.restore();
  if (act) drawPropFront(ctx, act, x, y, k, face, s.now);
  if (act && act.emote !== 'none') emote(ctx, act, x, y - (g.kid ? 34 : 50), s.now + g.id * 53);
  if (mood === 'furious' && !asleep) {
    ctx.fillStyle = '#e0303c';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('#', x + 12 * k, y - 44 * k);
  }
  const last = g.diary[g.diary.length - 1];
  if (last && last.kind === 'witness' && s.world.tick - last.tick < 6) cameraFlash(ctx, x + 10 * face, y - 30 * k);
  if (s.selected?.kind === 'guest' && s.selected.id === g.id) {
    ctx.strokeStyle = '#2f80ed';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 24 * k, 26 * k, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** The guest drawn around (0, 0) at their feet, facing right. */
function figure(ctx: CanvasRenderingContext2D, species: string, look: Look, pose: Pose, mood: MoodWord, asleep: boolean, clock: number) {
  const sitting = pose === 'sit';
  const by = sitting ? -10 : -12;
  const hy = sitting ? -30 : -34;
  behind(ctx, species, look, by);
  // Feet.
  ctx.fillStyle = species === 'duck' || species === 'penguin' ? look.accent : look.body;
  if (sitting) ellipse(ctx, 9, -3, 6, 3);
  else {
    const swing = pose === 'walk' ? Math.sin(clock / 120) * 3 : 0;
    ellipse(ctx, -5 + swing, -2, 5, 3);
    ellipse(ctx, 5 - swing, -2, 5, 3);
  }
  // Body and belly.
  ctx.fillStyle = look.body;
  ellipse(ctx, 0, by, 10, sitting ? 10 : 12);
  if (look.belly) {
    ctx.fillStyle = look.belly;
    ellipse(ctx, 1, by + 2, 6, sitting ? 6 : 8, false);
  }
  // Arms.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillStyle = look.body;
  if (pose === 'stretch') {
    line(ctx, -7, by - 6, -12, by - 24);
    line(ctx, 7, by - 6, 12, by - 24);
  } else if (species !== 'penguin' && species !== 'duck' && species !== 'owl') {
    ellipse(ctx, 9, by + 1, 3.5, 5.5);
  } else {
    ellipse(ctx, 9, by, 3, 7);
  }
  // Head, then the species' features on it.
  ctx.fillStyle = look.body;
  circle(ctx, 0, hy, 11);
  ctx.stroke();
  headFeatures(ctx, species, look, hy);
  faceFor(ctx, species, look, mood, asleep, hy);
}

/** Tails, ears, spikes: everything drawn behind the body. */
function behind(ctx: CanvasRenderingContext2D, species: string, look: Look, by: number) {
  ctx.fillStyle = look.body;
  switch (species) {
    case 'fox':
      ctx.save();
      ctx.translate(-10, by + 4);
      ctx.rotate(-0.6);
      ellipse(ctx, 0, 0, 6, 12);
      ctx.fillStyle = '#fff4e6';
      ellipse(ctx, 0, -9, 3.5, 4, false);
      ctx.restore();
      break;
    case 'raccoon':
      ctx.save();
      ctx.translate(-11, by + 3);
      ctx.rotate(-0.5);
      ellipse(ctx, 0, 0, 5, 12);
      ctx.fillStyle = look.accent;
      for (const t of [-6, 0, 6]) ctx.fillRect(-5, t - 1.5, 10, 3);
      ctx.restore();
      break;
    case 'cat':
      ctx.lineWidth = 3;
      ctx.strokeStyle = look.body;
      ctx.beginPath();
      ctx.moveTo(-8, by + 6);
      ctx.quadraticCurveTo(-20, by, -14, by - 12);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      break;
    case 'hedgehog':
      ctx.fillStyle = look.accent;
      for (let i = 0; i < 6; i++) {
        const a = -2.6 + i * 0.4;
        tri(ctx, Math.cos(a) * 9 - 2, by + Math.sin(a) * 11, Math.cos(a + 0.3) * 9 - 2, by + Math.sin(a + 0.3) * 11, Math.cos(a + 0.15) * 17 - 2, by + Math.sin(a + 0.15) * 19);
      }
      break;
    case 'pig':
      ctx.strokeStyle = look.accent;
      ctx.beginPath();
      ctx.arc(-11, by + 4, 3, 0, Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = INK;
      break;
    case 'bunny':
      circle(ctx, -10, by + 6, 4);
      ctx.stroke();
      break;
  }
}

function headFeatures(ctx: CanvasRenderingContext2D, species: string, look: Look, hy: number) {
  ctx.fillStyle = look.body;
  switch (species) {
    case 'bunny':
      for (const ex of [-4, 4]) {
        ctx.fillStyle = look.body;
        ellipse(ctx, ex, hy - 17, 3.5, 10);
        ctx.fillStyle = look.accent;
        ellipse(ctx, ex, hy - 17, 1.5, 6.5, false);
      }
      break;
    case 'cat':
    case 'fox':
      for (const s of [-1, 1]) {
        ctx.fillStyle = look.body;
        tri(ctx, s * 9, hy - 5, s * 2, hy - 9, s * 9, hy - 18);
      }
      if (species === 'fox') {
        ctx.fillStyle = '#fff4e6';
        ellipse(ctx, 5, hy + 4, 6, 4, false);
      }
      break;
    case 'bear':
    case 'raccoon':
      for (const ex of [-8, 8]) {
        ctx.fillStyle = look.body;
        circle(ctx, ex, hy - 8, 4.5);
        ctx.stroke();
      }
      if (species === 'bear') {
        ctx.fillStyle = look.belly!;
        ellipse(ctx, 4, hy + 4, 5, 3.5, false);
      } else {
        ctx.fillStyle = look.accent;
        ellipse(ctx, 2, hy - 2, 9, 3.5, false);
      }
      break;
    case 'pig':
      for (const s of [-1, 1]) tri(ctx, s * 9, hy - 6, s * 3, hy - 9, s * 11, hy - 14);
      break;
    case 'owl':
      for (const s of [-1, 1]) tri(ctx, s * 9, hy - 6, s * 3, hy - 8, s * 10, hy - 16);
      ctx.fillStyle = look.belly!;
      ellipse(ctx, 2, hy, 9, 7, false);
      break;
    case 'frog':
      for (const ex of [-5, 5]) {
        ctx.fillStyle = look.body;
        circle(ctx, ex + 1, hy - 9, 5);
        ctx.stroke();
      }
      break;
    case 'duck':
      ctx.strokeStyle = look.body;
      ctx.lineWidth = 2.5;
      line(ctx, 0, hy - 11, -2, hy - 16);
      line(ctx, 0, hy - 11, 3, hy - 16);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      break;
    case 'sloth':
      ctx.fillStyle = look.belly!;
      ellipse(ctx, 2, hy + 1, 9, 7, false);
      ctx.fillStyle = look.accent;
      for (const ex of [-3, 6]) {
        ctx.save();
        ctx.translate(ex, hy - 1);
        ctx.rotate(0.4);
        ellipse(ctx, 0, 0, 3.5, 2.2, false);
        ctx.restore();
      }
      break;
    case 'penguin':
      ctx.fillStyle = '#ffffff';
      ellipse(ctx, 3, hy + 1, 7, 6, false);
      break;
    case 'hedgehog':
      ctx.fillStyle = look.accent;
      ctx.beginPath();
      ctx.arc(-1, hy - 3, 10, Math.PI * 0.9, Math.PI * 1.7);
      ctx.fill();
      break;
  }
}

const BEAKED = ['duck', 'owl', 'penguin'];

function faceFor(ctx: CanvasRenderingContext2D, species: string, look: Look, mood: MoodWord, asleep: boolean, hy: number) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  const eyeY = species === 'frog' ? hy - 9 : hy - 2;
  const eyes = species === 'frog' ? [-4, 6] : [-1, 7];
  const big = species === 'owl' ? 3.2 : 1.8;
  for (const ex of eyes) {
    if (asleep) line(ctx, ex - 2, eyeY, ex + 2, eyeY);
    else {
      if (species === 'owl') {
        ctx.fillStyle = '#fff';
        circle(ctx, ex, eyeY, 4.2);
        ctx.fillStyle = INK;
      }
      circle(ctx, ex + 0.6, eyeY, big);
    }
  }
  // Grumpy and furious brows.
  if (!asleep && (mood === 'grumpy' || mood === 'furious')) {
    line(ctx, -4, eyeY - 5, 1, eyeY - 3);
    line(ctx, 10, eyeY - 5, 5, eyeY - 3);
  }
  if (BEAKED.includes(species)) {
    ctx.fillStyle = look.accent;
    tri(ctx, 9, hy + 1, 9, hy + 6, 16, hy + 3.5);
  } else if (species === 'pig') {
    ctx.fillStyle = look.accent;
    ellipse(ctx, 8, hy + 3, 4.5, 3.5);
    ctx.fillStyle = INK;
    circle(ctx, 7, hy + 3, 0.9);
    circle(ctx, 9.5, hy + 3, 0.9);
  } else {
    ctx.fillStyle = INK;
    circle(ctx, 9, hy + 2, 1.4);
  }
  if (!asleep) mouth(ctx, mood, species === 'frog' ? 2 : 4, hy + (species === 'pig' ? 8 : 6));
  ctx.fillStyle = mood === 'furious' ? 'rgba(224,48,60,0.55)' : 'rgba(255,120,140,0.45)';
  circle(ctx, -4, hy + 4, 2.4);
  circle(ctx, 10, hy + 4, 2.4);
}

function mouth(ctx: CanvasRenderingContext2D, mood: MoodWord, x: number, y: number) {
  ctx.beginPath();
  if (mood === 'delighted') {
    ctx.arc(x, y - 1, 3.2, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fillStyle = '#c0392b';
    ctx.fill();
  } else if (mood === 'happy') ctx.arc(x, y - 1, 2.8, 0.2 * Math.PI, 0.8 * Math.PI);
  else if (mood === 'okay') {
    ctx.moveTo(x - 2, y);
    ctx.lineTo(x + 2, y);
  } else ctx.arc(x, y + 3, 2.8, 1.2 * Math.PI, 1.8 * Math.PI);
  ctx.stroke();
}

/** Furniture-like props that sit behind the guest. */
function drawPropBehind(ctx: CanvasRenderingContext2D, a: Activity, x: number, y: number, k: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  if (a.id === 'yoga') {
    ctx.fillStyle = '#7fc8a9';
    roundRect(ctx, x - 22, y - 3, 44, 4, 2);
    ctx.fill();
  } else if (a.id === 'pillowFort') {
    ctx.fillStyle = '#ffffff';
    for (const [dx, dy] of [
      [-16, -8],
      [16, -8],
      [-10, -20],
      [10, -20],
      [0, -30],
    ]) {
      roundRect(ctx, x + dx * k - 9, y + dy * k - 5, 18, 10, 4);
      ctx.fill();
      ctx.stroke();
    }
  } else if (a.id === 'unpack' || a.id === 'pack') {
    ctx.fillStyle = '#8e5bd1';
    roundRect(ctx, x + 10, y - 10, 22, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f7ecd5';
    roundRect(ctx, x + 12, y - 20, 18, 10, 2);
    ctx.fill();
    ctx.stroke();
  } else if (a.id === 'piano' || (a.place === 'lobby' && a.spot === LOBBY_SPOT.piano)) {
    // The piano itself is lobby decor; the stool is drawn here.
    ctx.fillStyle = '#6b4a32';
    ctx.fillRect(x - 8, y - 12, 16, 4);
  }
}

/** Small props held in front of the guest. */
function drawPropFront(ctx: CanvasRenderingContext2D, a: Activity, x: number, y: number, k: number, face: number, now: number) {
  const hx = x + face * 10 * k;
  const hy = y - 14 * k;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  switch (a.id) {
    case 'read':
      ctx.fillStyle = '#e05a5a';
      ctx.fillRect(hx - 5, hy - 8, 10, 8);
      ctx.fillStyle = '#fff';
      ctx.fillRect(hx - 4, hy - 7, 8, 1.5);
      break;
    case 'phone':
      ctx.fillStyle = '#3d3d4d';
      roundRect(ctx, x + face * 9 - 2, y - 38 * k, 4, 8, 1);
      ctx.fill();
      break;
    case 'guitar':
      ctx.fillStyle = '#d4a017';
      ellipse(ctx, hx, hy, 6, 5);
      line(ctx, hx + face * 4, hy - 2, hx + face * 14, hy - 10);
      break;
    case 'postcard':
      ctx.fillStyle = '#fff8d6';
      ctx.fillRect(hx - 2, hy - 2, 12 * face, 8);
      ctx.strokeRect(hx - 2, hy - 2, 12 * face, 8);
      break;
    case 'snack':
    case 'eat':
      ctx.fillStyle = '#ffffff';
      ellipse(ctx, hx + face * 4, y - 19, 7, 2.5);
      ctx.fillStyle = a.id === 'eat' ? '#e0703c' : '#f2c14e';
      circle(ctx, hx + face * 4, y - 22, 3.5);
      break;
    case 'cafe':
    case 'chat':
      ctx.fillStyle = '#8b5a3c';
      ctx.fillRect(hx - 3, hy - 2, 7, 8);
      ctx.strokeRect(hx - 3, hy - 2, 7, 8);
      break;
    case 'stargaze':
      ctx.fillStyle = '#7a4f7f';
      ctx.save();
      ctx.translate(hx, hy - 10);
      ctx.rotate(-0.7 * face);
      ctx.fillRect(-2, -12, 5, 16);
      ctx.restore();
      line(ctx, hx, hy, hx - 4, y);
      line(ctx, hx, hy, hx + 4, y);
      break;
    case 'boardGame':
      ctx.fillStyle = '#f7ecd5';
      ctx.fillRect(x - 12 * face - 8, y - 22, 16, 4);
      ctx.fillStyle = '#e05a5a';
      circle(ctx, x - 12 * face - 4, y - 24, 1.8);
      ctx.fillStyle = '#3fb6b2';
      circle(ctx, x - 12 * face + 3, y - 24, 1.8);
      break;
    case 'puzzle':
      ctx.fillStyle = '#7fc8a9';
      ctx.fillRect(hx - 4, hy - 4, 6, 6);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(hx + 2, hy - 4, 6, 6);
      break;
    case 'visit':
      ctx.fillStyle = '#e05a8a';
      roundRect(ctx, hx - 4, hy - 4, 8, 8, 1);
      ctx.fill();
      ctx.stroke();
      line(ctx, hx, hy - 4, hx, hy + 4);
      break;
    case 'karaoke':
      ctx.fillStyle = '#3d3d4d';
      line(ctx, hx, hy - 6, hx - 2 * face, hy - 16);
      circle(ctx, hx - 2 * face, hy - 18, 3);
      break;
    case 'bath':
      ctx.fillStyle = '#dff6ff';
      for (let i = 0; i < 6; i++) circle(ctx, x - 14 + i * 6, y - 16 - ((i + Math.floor(now / 300)) % 2) * 3, 5);
      break;
  }
}

function emote(ctx: CanvasRenderingContext2D, a: Activity, x: number, y: number, clock: number) {
  const bob = Math.sin(clock / 300) * 2;
  ctx.textAlign = 'center';
  switch (a.emote) {
    case 'zzz':
      label(ctx, 'z Z', x + 14, y + 4 - ((clock / 400) % 6), '#7a6fd1', 12);
      break;
    case 'music':
      label(ctx, '♪ ♫', x + 12, y + bob, '#7a4f7f', 13);
      break;
    case 'heart':
      ctx.fillStyle = '#e05a8a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + 9, y + bob, 3.5, Math.PI, 0);
      ctx.arc(x + 16, y + bob, 3.5, Math.PI, 0);
      ctx.lineTo(x + 12.5, y + 8 + bob);
      ctx.closePath();
      ctx.fill();
      break;
    case 'splash':
      ctx.fillStyle = '#8fd0f0';
      for (const dx of [-8, 0, 8]) circle(ctx, x + dx, y + 6 + ((clock / 200 + dx) % 4), 2);
      break;
    case 'yum':
      label(ctx, 'yum!', x + 14, y + bob, '#e0703c', 10);
      break;
    case 'sparkle':
      ctx.fillStyle = '#f2c14e';
      for (const [dx, dy] of [
        [10, 0],
        [-10, 4],
      ])
        star(ctx, x + dx, y + dy + bob, 4);
      break;
    case 'chat':
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      roundRect(ctx, x + 6, y - 6 + bob, 18, 11, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      for (const dx of [10, 15, 20]) circle(ctx, x + dx, y - 0.5 + bob, 1.2);
      break;
    case 'question':
      label(ctx, '?', x + 12, y + bob, '#7a4f7f', 13);
      break;
    case 'steam':
      ctx.strokeStyle = a.id === 'pace' ? '#e0303c' : '#c9b49d';
      ctx.lineWidth = 1.5;
      for (const dx of [-4, 4]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + 8);
        ctx.quadraticCurveTo(x + dx + 4, y + 3 + bob, x + dx, y - 2);
        ctx.stroke();
      }
      break;
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r / 2.5 : r;
    const a = (i * Math.PI) / 4;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** Lobby furniture for guests: cafe tables, the piano, the queue line, and bags awaiting a bellhop. */
export function drawLobbyDecor(ctx: CanvasRenderingContext2D, w: World) {
  const y = floorLine(0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  // Cafe tables with stools.
  for (const t of [LOBBY_SPOT.cafe, LOBBY_SPOT.chat]) {
    ctx.fillStyle = '#c98f5f';
    ctx.fillRect(cx(t) + 8, y - 24, 22, 4);
    ctx.fillRect(cx(t) + 17, y - 24, 4, 24);
  }
  // Upright piano.
  const px = cx(LOBBY_SPOT.piano) - 2;
  ctx.fillStyle = '#3b2f4a';
  roundRect(ctx, px - 16, y - 46, 32, 46, 3);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 14, y - 26, 28, 5);
  ctx.fillStyle = INK;
  for (let i = 0; i < 6; i++) ctx.fillRect(px - 12 + i * 5, y - 26, 2, 3);
  label(ctx, 'Piano', px, y - 52, INK, 9);
  // Queue posts and rope from the desk toward the door.
  const q0 = cx(PLACES.desk + 1) - 14;
  const q1 = cx(PLACES.door - 1) + 14;
  ctx.fillStyle = '#d4a017';
  for (const qx of [q0, q1]) {
    ctx.fillRect(qx - 2, y - 26, 4, 26);
    circle(ctx, qx, y - 27, 3.5);
  }
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(q0, y - 24);
  ctx.quadraticCurveTo((q0 + q1) / 2, y - 14, q1, y - 24);
  ctx.stroke();
  if (w.deskQueue.length > 1) label(ctx, `${w.deskQueue.length} in line`, (q0 + q1) / 2, y - 66, '#fff', 10);
  drawBagPile(ctx, w, y);
}

/** Bags of checked-in guests still waiting at the desk for a bellhop. */
function drawBagPile(ctx: CanvasRenderingContext2D, w: World, y: number) {
  const carried = new Set(w.robots.map((r) => r.cargo).filter((c) => c !== null));
  const waiting = w.jobs.filter((j) => j.kind === 'luggage' && !j.done && !carried.has(j.id));
  let n = 0;
  for (const job of waiting) {
    const size = job.guest !== null ? w.parties[w.guests[job.guest].party].members.length : 1;
    for (let i = 0; i < size && n < 14; i++, n++) {
      const col = n % 4;
      const row = Math.floor(n / 4);
      const bx = cx(PLACES.desk) - 44 + col * 11;
      const species = job.guest !== null ? w.guests[job.guest].species : 'duck';
      drawBag(ctx, species, bx, y - 12 - row * 10, (job.id + i) % 4);
    }
  }
  if (waiting.length > 0) label(ctx, `${waiting.length} bag${waiting.length > 1 ? 's' : ''} waiting`, cx(PLACES.desk) - 22, y - 44 - Math.floor(Math.min(n, 13) / 4) * 10, '#fff', 9);
}

/** A room's towel rack and minibar, so a student can see a request coming. */
export function drawRoomStock(ctx: CanvasRenderingContext2D, room: Room, top: number) {
  const floorY = top + FLOOR_H - 12;
  const x = room.x0 * CELL;
  // Towel rack above the tub.
  const rx = x + 4 * CELL - 2;
  ctx.fillStyle = '#c9b49d';
  ctx.fillRect(rx, floorY - 50, 32, 3);
  for (let i = 0; i < Math.min(room.towels, 4); i++) {
    ctx.fillStyle = ['#ffffff', '#bfe6fb', '#fde2e4', '#d6f2df'][i];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    roundRect(ctx, rx + 1 + i * 8, floorY - 48, 7, 14, 2);
    ctx.fill();
    ctx.stroke();
  }
  // Minibar under the snack table.
  const mx = x + 3 * CELL + 22;
  ctx.fillStyle = '#e8e4f4';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  roundRect(ctx, mx, floorY - 16, 12, 16, 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < Math.min(room.minibar, 3); i++) {
    ctx.fillStyle = ['#f2c14e', '#e05a5a', '#7fc8a9'][i];
    circle(ctx, mx + 6, floorY - 12 + i * 4, 1.6);
  }
}

/** A badge for each room's party mood, shown on the door plaque. */
export function moodColor(mood: number): string {
  const word = moodWord(mood);
  return { delighted: '#7fd47c', happy: '#c7f0c2', okay: '#fff1a8', grumpy: '#ffcf8a', furious: '#ff9b9b' }[word];
}

/** Text for the job a guest is waiting on, for tooltips and panels. */
export function waitingText(w: World, g: Guest): string | null {
  const jobs = w.jobs.filter((j) => j.guest === g.id && !j.done);
  if (jobs.length === 0) return null;
  return jobs.map((j) => `${JOBS[j.kind].label} (${w.tick - j.posted} min)`).join(', ');
}

/** The guest lift car with whoever is riding it. */
export function guestLiftRiders(w: World): Guest[] {
  return w.guests.filter((g) => g.state !== 'gone' && g.x === LIFT_X && g.lift > 0);
}

/** Draws a species portrait into a small canvas, for the species guide. */
export function drawPortrait(canvas: HTMLCanvasElement, species: string, kid = false) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height - 6);
  const k = (canvas.height / 64) * (kid ? 0.7 : 1);
  ctx.scale(k, k);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  figure(ctx, species, LOOKS[species] ?? LOOKS.bunny, 'stand', 'happy', false, 0);
  ctx.restore();
}

/** A little camera with a flash, for guests snapping robot drama. */
function cameraFlash(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#3d3d4d';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  roundRect(ctx, x - 6, y - 4, 12, 8, 2);
  ctx.fill();
  ctx.fillStyle = '#bfe6fb';
  circle(ctx, x, y, 2.2);
  ctx.fillStyle = 'rgba(255,240,150,0.85)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4 : 11;
    const a = (i * Math.PI) / 5;
    ctx.lineTo(x + 6 + Math.cos(a) * r, y - 8 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/** One piece of luggage, packed the way its species would. */
function drawBag(ctx: CanvasRenderingContext2D, species: string, x: number, y: number, tint: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.fillStyle = ['#8e5bd1', '#e05a5a', '#3fb6b2', '#f29a38'][tint];
  if (species === 'duck' || species === 'frog') {
    // A swim ring.
    ctx.fillStyle = '#ff9b9b';
    ctx.beginPath();
    ctx.arc(x + 5, y + 5, 5, 0, Math.PI * 2);
    ctx.arc(x + 5, y + 5, 2, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.stroke();
  } else if (species === 'penguin') {
    // A cooler, naturally.
    ctx.fillStyle = '#bfe6fb';
    roundRect(ctx, x, y + 1, 10, 9, 1);
    ctx.fill();
    ctx.stroke();
  } else if (species === 'bear') {
    // A honey jar the size of a suitcase.
    ctx.fillStyle = '#f2c14e';
    roundRect(ctx, x, y, 10, 10, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, x, y, 10, 10, 2);
    ctx.fill();
    ctx.stroke();
  }
}
