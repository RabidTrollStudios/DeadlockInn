// The page: runs the world, draws it, and wires up the controls and panels.
// Any moment can be opened by URL: ?scenario=standoff&seed=1&tick=600&select=r0&tab=inspect

import { SCENARIOS } from '../sim/scenarios';
import type { World } from '../sim/types';
import { createWorld, hashWorld, runTo, step, summary } from '../sim/world';
import { BANNER, boardPanel, clockText, guestPanel, incidentsPanel, reviewsPanel, robotPanel, scenarioPanel, type Tab } from './panels';
import { CANVAS_H, CANVAS_W, draw, floorLine, pick, snapshot, type Before, type Scene } from './render';

const $ = <T extends HTMLElement>(id: string) => document.querySelector(`[data-testid="${id}"]`) as T;
const canvas = $<HTMLCanvasElement>('hotel');
const ctx = canvas.getContext('2d')!;
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const params = new URLSearchParams(location.search);
let scenarioId = params.get('scenario') ?? SCENARIOS[0].id;
let world: World = createWorld(scenarioId, params.has('seed') ? Number(params.get('seed')) : undefined);
let before: Before | null = null;
let selected: Scene['selected'] = parseSelect(params.get('select'));
let tab: Tab = (params.get('tab') as Tab) ?? 'inspect';
/** Ticks per second at 1x. */
const BASE_SPEED = 8;
let speed = 4;
let playing = false;
let acc = 0;
let lastFrame = 0;
let bannerUntil = 0;
let seenIncidents = 0;
let panelTick = -1;

function parseSelect(v: string | null): Scene['selected'] {
  if (!v) return null;
  const id = Number(v.slice(1));
  return v[0] === 'r' ? { kind: 'robot', id } : v[0] === 'g' ? { kind: 'guest', id } : null;
}

function load(id: string, seed: number | undefined, tick = 0) {
  scenarioId = id;
  world = createWorld(id, seed);
  runTo(world, tick);
  before = null;
  acc = 0;
  seenIncidents = world.incidents.length;
  hideBanner();
  if (selected?.kind === 'robot' && selected.id >= world.robots.length) selected = null;
  $<HTMLSelectElement>('scenario').value = id;
  $<HTMLInputElement>('seed').value = String(world.seed);
  panelTick = -1;
  updateUrl();
}

function updateUrl() {
  const q = new URLSearchParams({ scenario: scenarioId, seed: String(world.seed) });
  if (world.tick > 0) q.set('tick', String(world.tick));
  if (selected) q.set('select', `${selected.kind[0]}${selected.id}`);
  history.replaceState(null, '', `?${q}`);
}

function setPlaying(on: boolean) {
  playing = on && world.tick < world.scenario.ticks;
  $('play').textContent = playing ? 'Pause' : 'Play';
  if (!playing) updateUrl();
}

function tickOnce() {
  if (world.tick >= world.scenario.ticks) {
    setPlaying(false);
    showBanner('CHECKOUT TIME', shiftReport());
    return;
  }
  before = snapshot(world);
  step(world);
  if (world.incidents.length > seenIncidents) {
    const inc = world.incidents[world.incidents.length - 1];
    seenIncidents = world.incidents.length;
    showBanner(BANNER[inc.kind], inc.text);
    if ($<HTMLInputElement>('auto-pause').checked) {
      setPlaying(false);
      if (!selected) selected = { kind: 'robot', id: inc.robots[0] };
    }
  }
}

function shiftReport(): string {
  const s = summary(world);
  return `${s.jobsDone} jobs done, ${s.deadlocks} standoffs, ${s.livelocks} polite dances, ${s.starvations} starvations, ${s.doubles} double deliveries. Guests gave ${s.stars || '-'} stars.`;
}

function showBanner(title: string, text: string) {
  const b = $('banner');
  b.innerHTML = `${title}<small>${text.replace(/</g, '&lt;')}</small>`;
  b.hidden = false;
  bannerUntil = performance.now() + 3500;
}

function hideBanner() {
  $('banner').hidden = true;
  bannerUntil = 0;
}

function renderPanel() {
  const panel = $('panel');
  let html = '';
  if (tab === 'inspect') {
    if (selected?.kind === 'robot') html = robotPanel(world, world.robots[selected.id]);
    else if (selected?.kind === 'guest') html = guestPanel(world, world.guests[selected.id]);
    else html = scenarioPanel(world);
  } else if (tab === 'incidents') html = incidentsPanel(world);
  else if (tab === 'board') html = boardPanel(world);
  else html = reviewsPanel(world);
  panel.innerHTML = html;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
}

function renderStatus() {
  $('clock').textContent = `${clockText(world.tick)}  (tick ${world.tick} of ${world.scenario.ticks})`;
  const s = summary(world);
  $('stats').textContent = `${s.jobsDone} jobs done · ${world.guests.filter((g) => g.state !== 'gone').length} guests`;
  $('incident-count').textContent = world.incidents.length ? `(${world.incidents.length})` : '';
  $('hash').textContent = `#${hashWorld(world)}`;
  for (const n of [1, 4, 16]) $(`speed-${n}`).classList.toggle('on', speed === n);
}

function frame(now: number) {
  const dt = Math.min(0.25, Math.max(0, (now - (lastFrame || now)) / 1000));
  lastFrame = now;
  if (playing) {
    acc += dt * BASE_SPEED * speed;
    while (acc >= 1 && playing) {
      acc -= 1;
      tickOnce();
    }
    if (!playing) acc = 0;
  }
  if (bannerUntil && now > bannerUntil && playing) hideBanner();
  // A paused moment always draws the same (blinks and shakes freeze), so screenshots are stable.
  draw(ctx, { world, before, t: playing ? Math.min(1, acc) : 1, selected, now: playing ? now : 0 });
  if (panelTick !== world.tick) {
    panelTick = world.tick;
    renderPanel();
    renderStatus();
  }
  requestAnimationFrame(frame);
}

function scrollToFloor(floor: number) {
  const scroller = $('scroller');
  const k = canvas.getBoundingClientRect().width / canvas.width;
  scroller.scrollTop = floorLine(floor) * k - scroller.clientHeight / 2;
}

// Controls.
const select = $<HTMLSelectElement>('scenario');
select.innerHTML = SCENARIOS.map((s) => `<option value="${s.id}">${s.name} (${s.hazard})</option>`).join('');
select.addEventListener('change', () => {
  selected = null;
  load(select.value, undefined);
  setPlaying(false);
});
$<HTMLInputElement>('seed').addEventListener('change', (e) => {
  const v = Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1));
  load(scenarioId, v);
  setPlaying(false);
});
$('play').addEventListener('click', () => {
  hideBanner();
  setPlaying(!playing);
});
$('step').addEventListener('click', () => {
  setPlaying(false);
  tickOnce();
  updateUrl();
});
$('restart').addEventListener('click', () => {
  load(scenarioId, world.seed);
  setPlaying(false);
});
for (const n of [1, 4, 16]) $(`speed-${n}`).addEventListener('click', () => ((speed = n), renderStatus()));
for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button'))
  b.addEventListener('click', () => {
    tab = b.dataset.tab as Tab;
    renderPanel();
  });
canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const k = canvas.width / rect.width;
  selected = pick({ world, before: null, t: 1, selected, now: 0 }, (e.clientX - rect.left) * k, (e.clientY - rect.top) * k);
  tab = 'inspect';
  renderPanel();
  updateUrl();
});
$('panel').addEventListener('click', (e) => {
  const el = e.target as HTMLElement;
  if (el.dataset.jump !== undefined) {
    const inc = world.incidents[Number(el.dataset.jump)];
    selected = { kind: 'robot', id: inc.robots[0] };
    load(scenarioId, world.seed, inc.tick + 1);
    setPlaying(false);
    tab = 'inspect';
    scrollToFloor(world.robots[inc.robots[0]].floor);
    renderPanel();
  } else if (el.dataset.select !== undefined) {
    selected = { kind: 'robot', id: Number(el.dataset.select) };
    scrollToFloor(world.robots[selected.id].floor);
    renderPanel();
    updateUrl();
  }
});

/** Hooks for tests and for poking at the game from the console. */
declare global {
  interface Window {
    deadlockInn: unknown;
  }
}
window.deadlockInn = {
  world: () => world,
  tick: () => world.tick,
  hash: () => hashWorld(world),
  summary: () => summary(world),
  incidents: () => world.incidents.map((i) => ({ ...i })),
  playing: () => playing,
  /** Rebuilds the run and plays it forward to a tick. */
  goto: (tick: number) => {
    load(scenarioId, world.seed, tick);
    setPlaying(false);
  },
};

load(scenarioId, params.has('seed') ? Number(params.get('seed')) : undefined, Number(params.get('tick') ?? 0));
requestAnimationFrame(() => scrollToFloor(selected?.kind === 'robot' ? world.robots[selected.id].floor : 0));
requestAnimationFrame(frame);
