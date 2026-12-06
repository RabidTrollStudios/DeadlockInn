// The timeline under the hotel: a slider across the whole shift, with a mark for every incident
// so far. Dragging it replays the level from its seed to that tick, exactly like opening the
// moment by URL.

import type { World } from '../sim/types';
import { BANNER, clockText } from './panels';

const COLORS: Record<string, string> = { deadlock: '#d64545', livelock: '#a75bd6', starvation: '#f29a38', double: '#2f80ed' };

export interface Timeline {
  /** Brings the slider and the marks up to date with the world. */
  update(w: World): void;
}

/** Wires up the slider. `jump` is called with the tick to replay to when the student lets go. */
export function makeTimeline(root: HTMLElement, jump: (tick: number) => void): Timeline {
  root.innerHTML = `<input type="range" min="0" step="1" data-testid="timeline" aria-label="Shift timeline" />
    <div class="marks" data-testid="timeline-marks"></div><span class="readout" data-testid="timeline-readout"></span>`;
  const slider = root.querySelector('input')!;
  const marks = root.querySelector<HTMLElement>('.marks')!;
  const readout = root.querySelector<HTMLElement>('.readout')!;
  let dragging = false;
  let shownIncidents = -1;
  let shownLength = -1;
  slider.addEventListener('input', () => {
    dragging = true;
    readout.textContent = `${clockText(Number(slider.value))} (tick ${slider.value})`;
  });
  slider.addEventListener('change', () => {
    dragging = false;
    jump(Number(slider.value));
  });
  // Clicking a mark replays the shift to just after that incident.
  marks.addEventListener('click', (e) => {
    const tick = (e.target as HTMLElement).dataset.mark;
    if (tick !== undefined) jump(Number(tick) + 1);
  });
  return {
    update(w: World) {
      const length = w.scenario.ticks;
      if (length !== shownLength) {
        slider.max = String(length);
        shownLength = length;
        shownIncidents = -1;
      }
      if (!dragging) {
        slider.value = String(w.tick);
        readout.textContent = `${clockText(w.tick)} (tick ${w.tick})`;
      }
      if (w.incidents.length !== shownIncidents) {
        shownIncidents = w.incidents.length;
        marks.innerHTML = w.incidents
          .map((inc) => `<button class="mark" data-mark="${inc.tick}" style="left:${(inc.tick / length) * 100}%;background:${COLORS[inc.kind]}" title="${BANNER[inc.kind]} at ${clockText(inc.tick)}"></button>`)
          .join('');
      }
    },
  };
}
