// Side panels, as HTML strings: the selected robot and its tree, a guest, incidents, the job
// board and reviews. Nothing here changes the world.

import { describe, flatten, HELP } from '../sim/bt';
import { waitsOn } from '../sim/detect';
import { clockOf, JOBS } from '../sim/hotel';
import type { Guest, Incident, Robot, World } from '../sim/types';

export type Tab = 'inspect' | 'incidents' | 'board' | 'reviews';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

export function clockText(tick: number): string {
  const { day, hour, minute } = clockOf(tick);
  return `Day ${day}, ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export const BANNER: Record<Incident['kind'], string> = {
  deadlock: 'STANDOFF!',
  livelock: 'AFTER YOU!',
  starvation: 'STARVING!',
  double: 'TOWEL FIGHT!',
};

const MOOD_TEXT: Record<string, string> = {
  happy: 'Busy and happy',
  idle: 'Nothing to do',
  waiting: 'Waiting',
  worried: 'Waiting... and waiting',
  angry: 'Stuck in a standoff',
  dizzy: 'Busy going nowhere',
  sad: 'Starving for a turn',
  proud: 'Just finished a job!',
};

function robotFacts(w: World, r: Robot): string {
  const wait = r.waitingOn;
  let waiting = 'nothing';
  if (wait) {
    const other = waitsOn(w, r);
    const what = 'thing' in wait ? `the ${wait.thing}` : `corridor cell ${wait.cell}`;
    waiting = `${what} for ${w.tick - r.waitSince} ticks${other ? ` (${esc(other.name)} has it)` : ''}`;
  }
  const job = r.job !== null ? w.jobs[r.job] : null;
  const rows: [string, string][] = [
    ['Mood', MOOD_TEXT[r.mood]],
    ['Where', r.riding ? 'In the elevator' : `${r.floor === 0 ? 'Lobby floor' : `Floor ${r.floor}`}, cell ${r.x}`],
    ['Holding', r.holding.length ? r.holding.join(', ') : 'nothing'],
    ['Waiting for', waiting],
    ['Job', job ? `#${job.id} ${JOBS[job.kind].label}, room ${w.rooms[job.room].number}${job.claimedBy !== r.id ? ' (someone else signed it too!)' : ''}` : 'none'],
    ['Jobs done', String(r.jobsDone)],
    ['Priority', r.priority > 1 ? `${r.priority} (VIP)` : String(r.priority)],
  ];
  return `<dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

/** The tree as an outline, coloured by what each node returned on the current tick. */
export function treeView(w: World, r: Robot): string {
  const lines = flatten(r.tree).map(({ node, depth }) => {
    const fresh = r.lastTick[node.id] === w.tick - 1;
    const status = fresh ? r.lastStatus[node.id] : 'idle';
    const active = node.id === r.active ? ' active' : '';
    const kind = node.def.label ? `<span class="kind">${node.kind}</span> ` : '';
    return `<li class="node ${status}${active}" style="--depth:${depth}" title="${esc(HELP[node.kind] ?? '')}" data-node="${node.id}">${kind}${esc(describe(node.def))}</li>`;
  });
  return `<ul class="tree" data-testid="tree">${lines.join('')}</ul>`;
}

export function robotPanel(w: World, r: Robot): string {
  return `<h2 data-testid="inspect-name">${esc(r.name)} <small>${r.role}</small></h2>
    ${robotFacts(w, r)}
    <h3>Behavior tree</h3>
    <p class="legend"><span class="running">running</span> <span class="success">success</span> <span class="failure">failure</span> <span class="idle">not ticked</span></p>
    ${treeView(w, r)}`;
}

export function guestPanel(w: World, g: Guest): string {
  const jobs = g.jobs.map((id) => w.jobs[id]);
  const rows = jobs.map((j) => `<li>${JOBS[j.kind].label}: ${j.done ? `arrived after ${j.doneTick - j.posted} min${j.doneBy.length > 1 ? `, ${j.doneBy.length} times!` : ''}` : `waiting ${w.tick - j.posted} min`}</li>`);
  return `<h2 data-testid="inspect-name">${esc(g.name)} <small>${g.species}</small></h2>
    <dl class="facts"><dt>Room</dt><dd>${w.rooms[g.room].number}</dd><dt>Doing</dt><dd>${g.state === 'inRoom' ? g.activity : g.state}</dd>
    <dt>Checks out</dt><dd>${clockText(g.checkout)}</dd></dl>
    <h3>Asked for</h3><ul class="plain">${rows.join('') || '<li>Nothing yet</li>'}</ul>`;
}

export function scenarioPanel(w: World): string {
  const sc = w.scenario;
  const crew = w.robots.map((r) => `<li><button class="link" data-select="${r.id}">${esc(r.name)}</button> ${r.role}${r.priority > 1 ? ' (VIP)' : ''}</li>`);
  return `<h2>${esc(sc.name)} <small>${esc(sc.hazard)}</small></h2>
    <p>${esc(sc.blurb)}</p>
    <h3>Crew</h3><ul class="plain">${crew.join('')}</ul>
    <p class="hint">Click a robot or a guest to look inside.</p>`;
}

export function incidentsPanel(w: World): string {
  if (w.incidents.length === 0) return '<p class="hint" data-testid="no-incidents">No trouble yet.</p>';
  const items = w.incidents.map(
    (inc, i) => `<li class="incident ${inc.kind}" data-testid="incident">
      <b>${BANNER[inc.kind]}</b> <span class="when">${clockText(inc.tick)} (tick ${inc.tick})</span>
      <p>${esc(inc.text)}</p>
      <button data-jump="${i}" data-testid="jump-${i}">Show me</button></li>`,
  );
  return `<ul class="incidents">${items.join('')}</ul>`;
}

export function boardPanel(w: World): string {
  const open = w.jobs.filter((j) => !j.done && j.posted <= w.tick);
  const recent = w.jobs.filter((j) => j.done).slice(-8).reverse();
  const row = (j: World['jobs'][number]) => {
    const who = j.claimedBy !== null ? w.robots[j.claimedBy].name : '-';
    const flag = j.claims > 1 ? ` <span class="warn">taken ${j.claims}x</span>` : '';
    return `<tr><td>#${j.id}</td><td>${JOBS[j.kind].label}</td><td>${w.rooms[j.room].number}</td><td>${esc(who)}${flag}</td><td>${j.done ? 'done' : `${w.tick - j.posted} min`}</td></tr>`;
  };
  return `<h3>Open (${open.length})</h3><table class="board"><tr><th>Job</th><th>What</th><th>Room</th><th>Taken by</th><th>Age</th></tr>${open.map(row).join('')}</table>
    <h3>Recently done</h3><table class="board">${recent.map(row).join('')}</table>`;
}

export function reviewsPanel(w: World): string {
  if (w.reviews.length === 0) return '<p class="hint">No guests have checked out yet.</p>';
  const stars = (n: number) => '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '');
  return `<ul class="reviews">${w.reviews
    .slice()
    .reverse()
    .map((r) => `<li><b>${esc(r.guest)}</b>, room ${r.room} <span class="stars">${stars(r.stars)}</span><p>“${esc(r.text)}”</p></li>`)
    .join('')}</ul>`;
}
