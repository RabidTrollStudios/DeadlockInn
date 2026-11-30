// Guest-side panels: one guest up close (needs, mood, party, requests, diary), every party in
// the hotel at a glance, and the reviews they left.

import { leaderOf, partyJobs } from '../sim/guests';
import { JOBS } from '../sim/hotel';
import { ACTIVITIES, moodParts, moodWord } from '../sim/life';
import { partyFeeling, partyMood } from '../sim/reviews';
import { eventAt, EVENTS } from '../sim/events';
import { upcoming } from '../sim/bookings';
import { dailySqueak } from '../sim/news';
import { clockOf } from '../sim/hotel';
import { eventBonus } from '../sim/events';
import { rankActivities } from '../sim/life';
import { mergeBonus, PURPOSES, WEATHER_MOOD, type Weather } from '../sim/trips';
import { NEEDS, SPECIES, TRAITS } from '../sim/species';
import type { Guest, Party, World } from '../sim/types';
import { clockText } from './panels';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

const NEED_LABEL: Record<string, string> = { hunger: 'Full tummy', energy: 'Energy', hygiene: 'Clean', fun: 'Fun', social: 'Company' };

const STATE_TEXT: Record<Guest['state'], string> = {
  arriving: 'arriving',
  queue: 'waiting in line at the front desk',
  checkin: 'checking in',
  toRoom: 'heading to the room',
  inRoom: 'in the room',
  outing: 'out on the lobby floor',
  leaving: 'checking out',
  gone: 'checked out',
};

export function doingText(g: Guest): string {
  if (g.state === 'inRoom' || g.state === 'outing') {
    const a = ACTIVITIES[g.activity];
    if (!a) return STATE_TEXT[g.state];
    return g.busy ? a.label : `heading off: ${a.label}`;
  }
  return STATE_TEXT[g.state];
}

function bar(value: number): string {
  const pct = Math.round(value / 10);
  const tone = pct >= 60 ? 'good' : pct >= 30 ? 'meh' : 'low';
  return `<span class="bar ${tone}"><span style="width:${pct}%"></span></span>`;
}

function moodBadge(mood: number): string {
  const word = moodWord(mood);
  return `<span class="mood ${word}">${word} (${mood})</span>`;
}

function requestRows(w: World, party: Party): string {
  const rows = partyJobs(w, party).map((j) => {
    const what = JOBS[j.kind].label;
    if (!j.done) return `<li class="pending">${what}: waiting ${Math.max(0, w.tick - j.posted)} min${j.claimedBy !== null ? `, ${esc(w.robots[j.claimedBy].name)} is on it` : ', nobody has taken it yet'}</li>`;
    const times = j.doneBy.length > 1 ? `, delivered ${j.doneBy.length} times!` : '';
    return `<li>${what}: arrived after ${j.doneTick - j.posted} min${times}</li>`;
  });
  return rows.length ? `<ul class="plain">${rows.join('')}</ul>` : '<p class="hint">Nothing asked for yet.</p>';
}

export function guestPanel(w: World, g: Guest): string {
  const sp = SPECIES[g.species];
  const party = w.parties[g.party];
  const room = w.rooms[party.room];
  const members = party.members
    .map((id) => w.guests[id])
    .map((m) => (m.id === g.id ? `<b>${esc(m.name)}</b>` : `<button class="link" data-guest="${m.id}">${esc(m.name)}</button>`) + (m.kid ? ' (kid)' : ''))
    .join(', ');
  const needs = NEEDS.map((n) => `<dt>${NEED_LABEL[n]}</dt><dd>${bar(g.needs[n])}</dd>`).join('');
  const diary = g.diary
    .slice(-8)
    .reverse()
    .map((d) => `<li><span class="when">${clockText(d.tick)}</span> ${esc(d.text)}</li>`)
    .join('');
  const likes = sp.likes.map((a) => ACTIVITIES[a]?.label ?? a).join(', ');
  const dislikes = sp.dislikes.map((a) => ACTIVITIES[a]?.label ?? a).join(', ');
  const fan = g.fan !== null ? `<dt>Favourite</dt><dd>${esc(w.robots[g.fan].name)}, who was quick to help</dd>` : '';
  return `<h2 data-testid="inspect-name">${esc(g.name)} <small>${g.kid ? 'young ' : ''}${sp.name}, ${TRAITS[g.trait]?.label ?? g.trait}</small></h2>
    <dl class="facts">
      <dt>Mood</dt><dd data-testid="guest-mood">${moodBadge(g.mood)} ${moodWhy(w, g)}</dd>
      <dt>Doing</dt><dd>${doingText(g)}</dd>
      <dt>Room</dt><dd>${room.number} (${room.towels} towels, ${room.minibar} snacks in the minibar)</dd>
      <dt>Party</dt><dd>${members}</dd>
      <dt>Here for</dt><dd>${PURPOSES[party.purpose]?.label ?? party.purpose}${party.group ? `, with ${esc(party.group)}` : ''}${party.special ? ` (asked for ${party.special})` : ''}</dd>
      <dt>From</dt><dd>${esc(g.hometown)}; ${esc(g.hobby)}</dd>
      ${g.friends.length ? `<dt>Friends</dt><dd>${g.friends.map((id) => `<button class="link" data-guest="${id}">${esc(w.guests[id].name)}</button>`).join(', ')}</dd>` : ''}
      <dt>Checks out</dt><dd>${clockText(party.checkout)}</dd>
      <dt>Loves</dt><dd>${likes}</dd>
      <dt>Hates</dt><dd>${dislikes}</dd>
      ${fan}
    </dl>
    <h3>Needs</h3><dl class="facts needs" data-testid="guest-needs">${needs}</dl>${needsChart(g.needsLog)}
    <h3>Asked for</h3>${requestRows(w, party)}
    ${todayList(g)}${weighingUp(w, g)}
    <h3>Diary</h3>${diary ? `<ul class="diary" data-testid="diary">${diary}</ul>` : '<p class="hint">Nothing memorable yet.</p>'}`;
}

/** Every party currently at the inn, unhappiest first so trouble is easy to spot. */
export function guestsPanel(w: World): string {
  const parties = w.parties.filter((p) => leaderOf(w, p).state !== 'gone');
  if (parties.length === 0) return '<p class="hint">The inn is empty.</p>';
  const moodNow = (p: Party) => {
    const here = p.members.map((id) => w.guests[id]).filter((g) => g.state !== 'gone');
    return here.reduce((a, g) => a + g.mood, 0) / Math.max(1, here.length);
  };
  const rows = parties
    .slice()
    .sort((a, b) => moodNow(a) - moodNow(b) || a.id - b.id)
    .map((p) => {
      const lead = leaderOf(w, p);
      const waiting = partyJobs(w, p).filter((j) => !j.done && j.posted <= w.tick);
      const wait = waiting.length ? waiting.map((j) => `${JOBS[j.kind].label} ${w.tick - j.posted}m`).join(', ') : '';
      const where = p.checkedIn < 0 ? 'in line' : String(w.rooms[p.room].number);
      return `<tr data-testid="party-row"><td>${where}</td><td><canvas width="22" height="26" data-portrait="${lead.species}"></canvas> <button class="link" data-guest="${lead.id}">${esc(lead.name)}</button>${p.members.length > 1 ? ` +${p.members.length - 1}` : ''}</td><td><span class="mood ${partyFeeling(w, p)}">${partyFeeling(w, p)}</span></td><td class="warn">${wait}</td></tr>`;
    });
  const total = w.guests.filter((g) => g.state !== 'gone').length;
  return `${newspaper(w)}${guestOfTheDay(w)}${roomMap(w)}${badges(w)}${arrivals(w)}${hotelOverview(w)}<h3>Who's here</h3><p>${total} guests in ${parties.length} parties. ${w.deskQueue.length ? `${w.deskQueue.length} waiting at the desk.` : ''}</p>
    <table class="board"><tr><th>Room</th><th>Party</th><th>Mood</th><th>Waiting for</th></tr>${rows.join('')}</table>${speciesGuide()}`;
}

const HIGHLIGHT: Record<string, string> = {
  double: 'double delivery',
  witness: 'saw robot drama',
  missing: 'something never came',
  waited: 'long wait',
  queue: 'long queue',
  served: 'quick service',
  meal: 'room service',
  chat: 'made friends',
  complaint: 'complained at the desk',
  visit: 'visited a friend',
  birthday: 'birthday cake',
  restless: 'noisy neighbours',
  treat: 'joined an event',
};

/** Review filters: all, the bad ones, or one species. Kept between renders by the page. */
export let reviewFilter = 'all';
export function setReviewFilter(f: string) {
  reviewFilter = f;
}

function passes(r: World['reviews'][number]): boolean {
  if (reviewFilter === 'all') return true;
  if (reviewFilter === 'low') return r.stars < 3;
  if (reviewFilter === 'high') return r.stars >= 4;
  return r.species === reviewFilter;
}

function filterBar(w: World): string {
  const species = [...new Set(w.reviews.map((r) => r.species))].sort();
  const options = [
    ['all', 'All'],
    ['low', 'Under 3 stars'],
    ['high', '4 stars and up'],
    ...species.map((sp) => [sp, SPECIES[sp]?.name ?? sp]),
  ];
  return `<label>Show <select data-review-filter>${options.map(([v, t]) => `<option value="${v}" ${v === reviewFilter ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}

export function reviewsPanel(w: World): string {
  if (w.reviews.length === 0) return '<p class="hint">No guests have checked out yet.</p>';
  const stars = (n: number) => '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '');
  const avg = w.reviews.reduce((a, r) => a + r.stars, 0) / w.reviews.length;
  const items = w.reviews
    .filter(passes)
    .reverse()
    .map((r) => {
      const party = w.parties[r.party];
      const tags = r.highlights.map((h) => `<span class="tag">${HIGHLIGHT[h] ?? h}</span>`).join(' ');
      return `<li data-testid="review"><b class="title">${esc(r.title)}</b><br /><b>${esc(r.guest)}</b> <small>${SPECIES[r.species]?.name ?? r.species}, room ${r.room}${party.members.length > 1 ? `, party of ${party.members.length}` : ''}</small>
        <span class="stars">${stars(r.stars)}</span><p>“${esc(r.text)}”</p><p class="reply">Manager: ${esc(r.reply)}</p>${tags}<small class="when"> mood over the stay: ${partyMood(w, party)}</small></li>`;
    })
    .join('');
  return `<p>Average: <b>${avg.toFixed(1)}</b> stars from ${w.reviews.length} reviews.</p>${filterBar(w)}<ul class="reviews">${items || '<li class="hint">No reviews match.</li>'}</ul>`;
}

/** Average guest mood over the shift as a little line chart, one point per half hour. */
export function moodChart(log: number[]): string {
  if (log.length < 2) return '<p class="hint">The mood chart fills in as the day goes on.</p>';
  const W = 330;
  const H = 70;
  const step = W / Math.max(1, log.length - 1);
  const pts = log.map((m, i) => `${(i * step).toFixed(1)},${(H - (m / 100) * H).toFixed(1)}`).join(' ');
  const last = log[log.length - 1];
  const band = (lo: number, hi: number, fill: string) => `<rect x="0" y="${H - (hi / 100) * H}" width="${W}" height="${((hi - lo) / 100) * H}" fill="${fill}" />`;
  return `<svg class="chart" data-testid="mood-chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Average guest mood over the day, now ${last}">
    ${band(60, 100, '#e3f6e1')}${band(40, 60, '#fdf6d8')}${band(0, 40, '#fde4e4')}
    <polyline points="${pts}" fill="none" stroke="#7a4f7f" stroke-width="2.5" stroke-linejoin="round" />
    <circle cx="${((log.length - 1) * step).toFixed(1)}" cy="${(H - (last / 100) * H).toFixed(1)}" r="4" fill="#7a4f7f" />
  </svg>`;
}

/** The whole inn at a glance: mood over time, stars by species, what guests complain about. */
export function hotelOverview(w: World): string {
  const now = eventAt(w.tick);
  const bySpecies = new Map<string, number[]>();
  for (const r of w.reviews) bySpecies.set(r.species, [...(bySpecies.get(r.species) ?? []), r.stars]);
  const speciesRows = [...bySpecies.entries()]
    .map(([sp, stars]) => ({ sp, avg: stars.reduce((a, b) => a + b, 0) / stars.length, n: stars.length }))
    .sort((a, b) => a.avg - b.avg || (a.sp < b.sp ? -1 : 1))
    .map((r) => `<tr><td>${SPECIES[r.sp].name}</td><td>${r.avg.toFixed(1)}★</td><td>${r.n}</td></tr>`)
    .join('');
  const count = (kind: string) => w.guests.reduce((a, g) => a + g.diary.filter((d) => d.kind === kind).length, 0);
  const tallies = [
    ['Long waits', count('waited')],
    ['Never delivered', count('missing')],
    ['Double deliveries', count('double')],
    ['Saw robot drama', count('witness')],
    ['Kept awake by neighbours', count('restless')],
    ['Joined an event', count('treat')],
  ]
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join('');
  return `<h3>The inn today</h3>
    <p>${now ? `<b>${now.name}</b> is on now.` : `Today's events: ${EVENTS.map((e) => `${e.name} at ${e.from}:00`).join(', ')}.`}</p>
    ${moodChart(w.moodLog)}
    <dl class="facts" data-testid="hotel-tallies">${tallies}</dl>
    ${speciesRows ? `<h3>Stars by species</h3><table class="board"><tr><th>Species</th><th>Stars</th><th>Reviews</th></tr>${speciesRows}</table>` : ''}`;
}

const NEED_COLORS = ['#e0703c', '#7a6fd1', '#3fb6b2', '#f2c14e', '#e05a8a'];

/** One line per need over the stay, sampled every half hour. */
export function needsChart(log: number[][]): string {
  if (log.length < 2) return '';
  const W = 330;
  const H = 60;
  const step = W / (log.length - 1);
  const lines = NEEDS.map((_, n) => {
    const pts = log.map((row, i) => `${(i * step).toFixed(1)},${(H - (row[n] / 1000) * H).toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${NEED_COLORS[n]}" stroke-width="2" />`;
  }).join('');
  const key = NEEDS.map((need, n) => `<span style="color:${NEED_COLORS[n]}">■</span> ${NEED_LABEL[need]}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Needs over the stay">${lines}</svg><p class="legend">${key}</p>`;
}

/** A room up close: who's in it, what's left in it, and every job it has needed. */
export function roomPanel(w: World, index: number): string {
  const room = w.rooms[index];
  const party = room.party !== null ? w.parties[room.party] : null;
  const who = party
    ? party.members.map((id) => `<button class="link" data-guest="${id}">${esc(w.guests[id].name)}</button>`).join(', ')
    : room.state === 'dirty'
      ? 'Nobody. Waiting to be cleaned.'
      : 'Nobody. Ready for the next guests.';
  const jobs = w.jobs
    .filter((j) => j.room === index && j.posted <= w.tick)
    .slice(-10)
    .reverse()
    .map((j) => {
      const status = j.done ? `done in ${j.doneTick - j.posted} min${j.doneBy.length > 1 ? `, ${j.doneBy.length} times` : ''}` : `waiting ${w.tick - j.posted} min`;
      return `<tr><td>#${j.id}</td><td>${JOBS[j.kind].label}</td><td>${j.claimedBy !== null ? esc(w.robots[j.claimedBy].name) : '-'}</td><td class="${j.done ? '' : 'warn'}">${status}</td></tr>`;
    })
    .join('');
  return `<h2 data-testid="inspect-name">Room ${room.number} <small>${room.state}</small></h2>
    <dl class="facts">
      <dt>Guests</dt><dd>${who}</dd>
      ${party ? `<dt>Here for</dt><dd>${PURPOSES[party.purpose]?.label ?? party.purpose}</dd><dt>Feeling</dt><dd>${partyFeeling(w, party)}</dd><dt>Checks out</dt><dd>${clockText(party.checkout)}</dd>` : ''}
      <dt>Towels</dt><dd>${room.towels}</dd>
      <dt>Minibar</dt><dd>${room.minibar} snacks</dd>
    </dl>
    <h3>Jobs for this room</h3>${jobs ? `<table class="board">${jobs}</table>` : '<p class="hint">No jobs yet.</p>'}`;
}

/** Who's who: every species, with a portrait, what they love and what they can't stand. */
export function speciesGuide(): string {
  const rows = Object.values(SPECIES).map((sp) => {
    const habits = [sp.nocturnal ? 'up all night' : '', sp.stride > 1 ? 'takes their time' : ''].filter(Boolean).join(', ');
    return `<li><canvas width="48" height="56" data-portrait="${sp.id}"></canvas><div><b>${sp.name}</b>${habits ? ` <small>(${habits})</small>` : ''}<br />
      <small>Loves ${sp.likes.map((a) => ACTIVITIES[a]?.label ?? a).join(', ')}. Hates ${sp.dislikes.map((a) => ACTIVITIES[a]?.label ?? a).join(', ')}.</small></div></li>`;
  });
  return `<details class="guide"><summary>Who's who: the twelve species</summary><ul class="species">${rows.join('')}</ul></details>`;
}

/** What the guest has done today, as a short timetable. */
function todayList(g: Guest): string {
  if (g.history.length === 0) return '';
  const rows = g.history
    .slice(-8)
    .map((h) => {
      const { hour, minute } = clockOf(h.tick);
      return `<li><span class="when">${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}</span> ${ACTIVITIES[h.activity]?.label ?? h.activity}</li>`;
    })
    .join('');
  return `<h3>Today</h3><ul class="diary">${rows}</ul>`;
}

/**
 * The guest's top options right now, as scored by the same rules they choose by (without the
 * random nudge), so a student can see why they'll pick what they pick.
 */
function weighingUp(w: World, g: Guest): string {
  if (g.state !== 'inRoom' && g.state !== 'outing') return '';
  const party = w.parties[g.party];
  const bonus = mergeBonus(eventBonus(w.tick), PURPOSES[party.purpose]?.likes ?? {}, WEATHER_MOOD[w.weather as Weather] ?? {});
  const company = party.members.some((id) => id !== g.id && w.guests[id].state === 'inRoom');
  const top = rankActivities({ ...g, company }, clockOf(w.tick).hour, () => 0, bonus).slice(0, 3);
  if (top.length === 0) return '';
  return `<h3>Thinking about</h3><ol class="plain">${top.map((t) => `<li>${t.activity.label} <small>(${t.score})</small></li>`).join('')}</ol>`;
}

/** The Daily Squeak: yesterday's (or today's) biggest stories. */
export function newspaper(w: World): string {
  const day = clockOf(w.tick).day;
  const stories = dailySqueak(w, day);
  return `<div class="paper" data-testid="newspaper"><div class="masthead">The Daily Squeak <small>day ${day}, weather: ${w.weather}</small></div>
    ${stories.map((s) => `<h4>${esc(s.headline)}</h4><p>${esc(s.body)}</p>`).join('')}</div>`;
}

/** The happiest guest at the inn right now. Ties go to whoever arrived first. */
export function guestOfTheDay(w: World): string {
  const here = w.guests.filter((g) => g.state === 'inRoom' || g.state === 'outing');
  if (here.length === 0) return '';
  const best = here.reduce((a, b) => (b.mood > a.mood ? b : a));
  return `<p class="star-guest">Guest of the moment: <button class="link" data-guest="${best.id}">${esc(best.name)}</button>, ${doingText(best)} and ${moodWord(best.mood)}.</p>`;
}

/** The booking calendar's next arrivals, and how many were turned away because the inn was full. */
function arrivals(w: World): string {
  const next = upcoming(w, 5);
  const away = w.bookings.filter((b) => b.status === 'turnedAway').length;
  const rows = next.map((b) => `<li>${clockText(b.tick)}${b.group ? `: ${esc(b.group)}` : ''}</li>`).join('');
  return `<h3>Arriving soon</h3>${rows ? `<ul class="plain" data-testid="arrivals">${rows}</ul>` : '<p class="hint">No more bookings today.</p>'}${away ? `<p class="hint">${away} booking${away > 1 ? 's' : ''} turned away: no free rooms.</p>` : ''}`;
}

/** All 25 rooms at a glance, top floor first, coloured by state and mood. Click one to inspect it. */
function roomMap(w: World): string {
  const floors: string[] = [];
  for (let f = 5; f >= 1; f--) {
    const cells = w.rooms
      .filter((r) => r.floor === f)
      .map((r) => {
        const party = r.party !== null ? w.parties[r.party] : null;
        const feel = party ? partyFeeling(w, party) : r.state;
        return `<button class="room-cell ${feel}" data-room="${r.index}" title="Room ${r.number}: ${feel}">${r.number}</button>`;
      })
      .join('');
    floors.push(`<div class="room-row">${cells}</div>`);
  }
  return `<div class="room-map" data-testid="room-map">${floors.join('')}</div>`;
}

/** Little achievements the inn has earned so far this shift. */
function badges(w: World): string {
  const all = w.guests.flatMap((g) => g.diary);
  const earned = [
    [w.reviews.length > 0, 'First review'],
    [w.rooms.every((r) => r.state === 'occupied'), 'Full house'],
    [all.some((d) => d.kind === 'birthday'), 'Cake on time'],
    [w.reviews.some((r) => r.stars === 5), 'Five stars'],
    [w.parties.some((p) => p.group !== null && p.checkedIn >= 0), 'Group checked in'],
    [w.tick > 600 && !all.some((d) => d.kind === 'complaint'), 'No complaints yet'],
    [w.guests.some((g) => g.friends.length >= 3), 'Social butterfly'],
  ]
    .filter(([ok]) => ok)
    .map(([, name]) => `<span class="tag">${name}</span>`)
    .join(' ');
  return earned ? `<p class="badges">${earned}</p>` : '';
}

/** Why the mood is what it is: needs, waiting, surprises. */
function moodWhy(w: World, g: Guest): string {
  const party = w.parties[g.party];
  let grief = 0;
  for (const j of partyJobs(w, party)) if (!j.done && j.posted <= w.tick) grief += Math.min(30, Math.floor((w.tick - j.posted) / 6));
  const p = moodParts(g.needs, grief, g.boost);
  const bits = [`needs +${p.average}`, `lowest need +${p.lowest}`];
  if (p.grievance) bits.push(`waiting -${p.grievance}`);
  if (p.boost) bits.push(`${p.boost > 0 ? 'surprises +' : 'grumbles '}${p.boost}`);
  return `<small>(${bits.join(', ')})</small>`;
}
