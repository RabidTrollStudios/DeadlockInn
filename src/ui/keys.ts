// Keyboard shortcuts, and the help card that lists them. The page passes in what each key does,
// so this file only knows about keys, never about the world.

export interface KeyActions {
  playPause: () => void;
  step: () => void;
  speed: (n: number) => void;
  restart: () => void;
  cycleRobot: (by: number) => void;
  tab: (name: string) => void;
  scrollFloors: (by: number) => void;
  lobby: () => void;
  escape: () => void;
  /** Jump to the next (1) or previous (-1) incident. */
  incident: (by: number) => void;
}

/** Every shortcut: the keys that trigger it, what the help card says, and what it does. */
interface Shortcut {
  keys: string[];
  label: string;
  run: (a: KeyActions) => void;
}

export const SHORTCUTS: Shortcut[] = [
  { keys: [' '], label: 'Play or pause', run: (a) => a.playPause() },
  { keys: ['ArrowRight', '.'], label: 'Step one tick', run: (a) => a.step() },
  { keys: ['1'], label: 'Speed 1x', run: (a) => a.speed(1) },
  { keys: ['2'], label: 'Speed 4x', run: (a) => a.speed(4) },
  { keys: ['3'], label: 'Speed 16x', run: (a) => a.speed(16) },
  { keys: ['r'], label: 'Restart the level', run: (a) => a.restart() },
  { keys: [']'], label: 'Next robot', run: (a) => a.cycleRobot(1) },
  { keys: ['['], label: 'Previous robot', run: (a) => a.cycleRobot(-1) },
  { keys: ['ArrowUp'], label: 'Look one floor up', run: (a) => a.scrollFloors(1) },
  { keys: ['ArrowDown'], label: 'Look one floor down', run: (a) => a.scrollFloors(-1) },
  { keys: ['Home'], label: 'Back to the lobby', run: (a) => a.lobby() },
  { keys: ['i'], label: 'Inspect tab', run: (a) => a.tab('inspect') },
  { keys: ['g'], label: 'Guests tab', run: (a) => a.tab('guests') },
  { keys: ['t'], label: 'Trouble tab', run: (a) => a.tab('incidents') },
  { keys: ['b'], label: 'Job board tab', run: (a) => a.tab('board') },
  { keys: ['v'], label: 'Reviews tab', run: (a) => a.tab('reviews') },
  { keys: ['n'], label: 'Jump to the next trouble', run: (a) => a.incident(1) },
  { keys: ['p'], label: 'Jump back to the previous trouble', run: (a) => a.incident(-1) },
  { keys: ['Escape'], label: 'Close a card, or stop inspecting', run: (a) => a.escape() },
];

const NAMES: Record<string, string> = { ' ': 'Space', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc' };

/** The help card's contents. */
export function helpHtml(): string {
  const rows = SHORTCUTS.map((s) => `<tr><td>${s.keys.map((k) => `<kbd>${NAMES[k] ?? k.toUpperCase()}</kbd>`).join(' or ')}</td><td>${s.label}</td></tr>`).join('');
  return `<h2>Keyboard shortcuts</h2><table class="keys">${rows}<tr><td><kbd>?</kbd></td><td>Show or hide this card</td></tr></table>
    <p class="tip">Click a robot, a guest or a room to inspect it. Hover to see who is who.</p>
    <button data-testid="help-close">Close</button>`;
}

/** Listens for shortcuts, ignoring keys typed into the seed box or a dropdown. */
export function installKeys(actions: KeyActions, toggleHelp: () => void) {
  document.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '?') {
      toggleHelp();
      e.preventDefault();
      return;
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const hit = SHORTCUTS.find((s) => s.keys.includes(key));
    if (!hit) return;
    // Space on a focused button would also click it; handle it here only.
    e.preventDefault();
    hit.run(actions);
  });
}
