// The page: runs the world, draws it, and wires up the controls and panels.
// Any moment can be opened by URL: ?scenario=standoff&seed=1&tick=600&select=r0&tab=inspect

import { SCENARIOS } from '../sim/scenarios';
import type { World } from '../sim/types';
import { createWorld, hashWorld, runTo, step, summary } from '../sim/world';
import { drawPortrait } from './guestArt';
import { doingText, guestPanel, guestsPanel, reviewsPanel, roomPanel, setReviewFilter } from './guestPanels';
import { introHtml, INTROS } from './intro';
import { helpHtml, installKeys } from './keys';
import { makeTimeline } from './timeline';
import { BANNER, boardPanel, clockText, incidentsPanel, robotPanel, scenarioPanel, type Tab } from './panels';
import { CANVAS_H, CANVAS_W, draw, floorLine, pick, snapshot, type Before, type Scene } from './render';
import { FLOOR_H as FLOOR_STEP } from './canvas';

/** URL prefixes for what can be selected: r3 is robot 3, g12 guest 12, m7 room index 7. */
const PREFIX = { robot: 'r', guest: 'g', room: 'm' } as const;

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
  const kind = (Object.keys(PREFIX) as (keyof typeof PREFIX)[]).find((k) => PREFIX[k] === v[0]);
  return kind ? { kind, id } : null;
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
  if (selected) q.set('select', `${PREFIX[selected.kind]}${selected.id}`);
  history.replaceState(null, '', `?${q}`);
}

function setPlaying(on: boolean) {
  if (on) hideIntro();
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
  const best = world.reviews.slice().sort((a, b) => b.stars - a.stars || a.tick - b.tick)[0];
  const quote = best ? ` Best review: "${best.title}" from ${best.guest}.` : '';
  return `${s.jobsDone} jobs done, ${s.deadlocks} standoffs, ${s.livelocks} polite dances, ${s.starvations} starvations, ${s.doubles} double deliveries. ${s.reviews} reviews, ${s.stars || '-'} stars on average.${quote}`;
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
    else if (selected?.kind === 'room') html = roomPanel(world, selected.id);
    else html = scenarioPanel(world);
  } else if (tab === 'guests') html = guestsPanel(world);
  else if (tab === 'incidents') html = incidentsPanel(world);
  else if (tab === 'board') html = boardPanel(world);
  else html = reviewsPanel(world);
  panel.innerHTML = html;
  for (const c of panel.querySelectorAll<HTMLCanvasElement>('canvas[data-portrait]')) drawPortrait(c, c.dataset.portrait!);
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
}

function renderStatus() {
  $('clock').textContent = `${clockText(world.tick)}  (tick ${world.tick} of ${world.scenario.ticks})`;
  const s = summary(world);
  $('stats').textContent = `${s.jobsDone} jobs done · ${s.guests} guests · mood ${s.mood}${s.reviews ? ` · ${s.stars}★` : ''}`;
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
    timeline.update(world);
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
  showIntro();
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
$('panel').addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.dataset.reviewFilter === undefined) return;
  setReviewFilter(el.value);
  renderPanel();
});

// Hovering over someone names them and says what they're up to.
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const k = canvas.width / rect.width;
  const hit = pick({ world, before: null, t: 1, selected, now: 0 }, (e.clientX - rect.left) * k, (e.clientY - rect.top) * k);
  canvas.title = hit ? hoverText(hit) : '';
});

function hoverText(hit: NonNullable<Scene['selected']>): string {
  if (hit.kind === 'robot') {
    const r = world.robots[hit.id];
    return `${r.name} the ${r.role}${r.waitingOn ? ', waiting' : ''}`;
  }
  if (hit.kind === 'guest') {
    const g = world.guests[hit.id];
    return `${g.name}: ${doingText(g)}`;
  }
  return `Room ${world.rooms[hit.id].number}`;
}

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
  } else if (el.dataset.room !== undefined) {
    selected = { kind: 'room', id: Number(el.dataset.room) };
    tab = 'inspect';
    scrollToFloor(world.rooms[selected.id].floor);
    renderPanel();
    updateUrl();
  } else if (el.dataset.guest !== undefined) {
    selected = { kind: 'guest', id: Number(el.dataset.guest) };
    tab = 'inspect';
    scrollToFloor(world.guests[selected.id].floor);
    renderPanel();
    updateUrl();
  } else if (el.dataset.select !== undefined) {
    selected = { kind: 'robot', id: Number(el.dataset.select) };
    scrollToFloor(world.robots[selected.id].floor);
    renderPanel();
    updateUrl();
  }
});

// The timeline: drag to replay the shift to any tick.
const timeline = makeTimeline($('timeline-bar'), (tick) => {
  load(scenarioId, world.seed, tick);
  setPlaying(false);
});

/**
 * Moves to the next or previous incident. The next one may not have happened yet, so look ahead
 * in a copy of the run; the shift plays out the same way every time.
 */
function jumpToIncident(by: number) {
  const ahead = createWorld(scenarioId, world.seed);
  runTo(ahead, by > 0 ? ahead.scenario.ticks : world.tick);
  const ticks = ahead.incidents.map((i) => i.tick + 1);
  const target = by > 0 ? ticks.find((t) => t > world.tick) : ticks.filter((t) => t < world.tick).pop();
  if (target === undefined) return;
  load(scenarioId, world.seed, target);
  setPlaying(false);
}

// Level intro cards, shown when a level opens at the start of its shift.
function showIntro() {
  if (!INTROS[scenarioId] || world.tick > 0) return;
  const layer = $('intro-layer');
  layer.innerHTML = introHtml(scenarioId);
  layer.hidden = false;
}

function hideIntro() {
  $('intro-layer').hidden = true;
}

$('intro-layer').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).dataset.testid === 'intro-close' || e.target === e.currentTarget) hideIntro();
});

// Keyboard shortcuts and their help card.
const help = $('help');
help.innerHTML = helpHtml();
const toggleHelp = () => {
  help.hidden = !help.hidden;
  if (!help.hidden) hideIntro();
};
$('help-open').addEventListener('click', toggleHelp);
help.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).dataset.testid === 'help-close' || e.target === e.currentTarget) help.hidden = true;
});

function selectTab(name: string) {
  tab = name as Tab;
  renderPanel();
}

installKeys(
  {
    playPause: () => {
      hideBanner();
      setPlaying(!playing);
    },
    step: () => $('step').click(),
    speed: (n) => {
      speed = n === 1 ? 1 : n === 4 ? 4 : 16;
      renderStatus();
    },
    restart: () => $('restart').click(),
    cycleRobot: (by) => {
      const count = world.robots.length;
      const current = selected?.kind === 'robot' ? selected.id : by > 0 ? -1 : 0;
      selected = { kind: 'robot', id: (current + by + count) % count };
      tab = 'inspect';
      scrollToFloor(world.robots[selected.id].floor);
      renderPanel();
      updateUrl();
    },
    tab: selectTab,
    scrollFloors: (by) => {
      const scroller = $('scroller');
      const k = canvas.getBoundingClientRect().width / canvas.width;
      scroller.scrollTop -= by * FLOOR_STEP * k;
    },
    lobby: () => scrollToFloor(0),
    incident: (by) => jumpToIncident(by),
    escape: () => {
      if (!help.hidden) help.hidden = true;
      else if (!$('intro-layer').hidden) hideIntro();
      else {
        selected = null;
        renderPanel();
        updateUrl();
      }
    },
  },
  toggleHelp,
);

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
showIntro();
requestAnimationFrame(() => scrollToFloor(selected?.kind === 'robot' ? world.robots[selected.id].floor : 0));
requestAnimationFrame(frame);
