// Behavior trees: loading, checking and ticking. Trees are plain JSON, so an editor can write
// them and a test can compare them. Composites remember which child is running, so a robot
// picks up where it left off on the next tick instead of starting the tree over.

import type { NodeDef, Robot, Status, TreeNode, World } from './types';

export const COMPOSITES = ['Sequence', 'Selector'];
export const DECORATORS = ['Repeat', 'Invert', 'Succeed'];

/** Leaf kinds and the arguments each one requires. */
export const LEAVES: Record<string, string[]> = {
  WalkTo: ['to'],
  WaitFor: ['thing'],
  LetGo: ['thing'],
  RideTo: ['floor'],
  ReadBoard: ['job'],
  TakeJob: [],
  PickUp: [],
  DoJob: [],
  Wait: ['ticks'],
  Say: ['text'],
  HasJob: [],
  Holding: ['thing'],
};

/** Plain-language summary of every node kind, shown beside the tree. */
export const HELP: Record<string, string> = {
  Sequence: 'Runs children in order. Fails as soon as one fails.',
  Selector: 'Tries children in order. Succeeds as soon as one succeeds.',
  Repeat: 'Runs its child again each time it finishes (forever, or `times` times).',
  Invert: 'Swaps success and failure.',
  Succeed: 'Always succeeds once its child finishes.',
  WalkTo: 'Walks along this floor. In the service corridor it waits when the next cell is taken, or backs up politely with ifBlocked: "backUp".',
  WaitFor: 'Asks for a thing and waits, however long it takes, until it is handed over.',
  LetGo: 'Gives a thing back so someone else can have it.',
  RideTo: 'Rides the service elevator. Only works while holding it, from the elevator door.',
  ReadBoard: 'Looks at the job board for an untaken job of this kind. Reading takes a moment.',
  TakeJob: 'Writes your name on the job you spotted.',
  PickUp: 'Collects what the job needs: bags at the desk, towels, a meal, dirty laundry.',
  DoJob: 'Does the job at its drop-off, carrying everything it needs.',
  Wait: 'Waits a number of ticks.',
  Say: 'Says something.',
  HasJob: 'Succeeds if the robot has a job.',
  Holding: 'Succeeds if the robot holds the thing.',
};

export function loadTree(def: NodeDef): TreeNode {
  let next = 0;
  const build = (d: NodeDef): TreeNode => {
    const node: TreeNode = { id: next++, kind: d.kind, def: d, children: [] };
    const kids = d.children ?? (d.child ? [d.child] : []);
    node.children = kids.map(build);
    return node;
  };
  return build(def);
}

/** Every problem with a tree definition, as readable lines. Empty means it is fine. */
export function validateTree(def: NodeDef, path = 'root'): string[] {
  const errors: string[] = [];
  if (!def || typeof def.kind !== 'string') return [`${path}: node has no kind`];
  const where = `${path} (${def.kind})`;
  if (COMPOSITES.includes(def.kind)) {
    if (!Array.isArray(def.children) || def.children.length === 0) errors.push(`${where}: needs children`);
    else def.children.forEach((c, i) => errors.push(...validateTree(c, `${path}.${i}`)));
  } else if (DECORATORS.includes(def.kind)) {
    if (!def.child) errors.push(`${where}: needs a child`);
    else errors.push(...validateTree(def.child, `${path}.child`));
  } else if (def.kind in LEAVES) {
    for (const arg of LEAVES[def.kind]) if (def[arg] === undefined) errors.push(`${where}: missing "${arg}"`);
  } else {
    errors.push(`${where}: unknown kind`);
  }
  return errors;
}

export type LeafRunner = (node: TreeNode, robot: Robot, world: World) => Status;

/** Runs one node for one robot on this tick. */
export function tickNode(node: TreeNode, robot: Robot, world: World, leaf: LeafRunner): Status {
  const status = run(node, robot, world, leaf);
  robot.lastStatus[node.id] = status;
  robot.lastTick[node.id] = world.tick;
  return status;
}

function run(node: TreeNode, r: Robot, w: World, leaf: LeafRunner): Status {
  const mem = (r.mem[node.id] ??= {});
  switch (node.kind) {
    case 'Sequence':
    case 'Selector': {
      const stopOn: Status = node.kind === 'Sequence' ? 'failure' : 'success';
      for (let i = mem.at ?? 0; i < node.children.length; i++) {
        const s = tickNode(node.children[i], r, w, leaf);
        if (s === 'running') {
          mem.at = i;
          return 'running';
        }
        if (s === stopOn) {
          mem.at = 0;
          return s;
        }
      }
      mem.at = 0;
      return stopOn === 'failure' ? 'success' : 'failure';
    }
    case 'Repeat': {
      const s = tickNode(node.children[0], r, w, leaf);
      if (s === 'running') return 'running';
      mem.count = (mem.count ?? 0) + 1;
      const times = node.def.times as number | undefined;
      if (times !== undefined && mem.count >= times) {
        mem.count = 0;
        return 'success';
      }
      // One pass per tick at most, so an empty loop can never hang the world.
      return 'running';
    }
    case 'Invert': {
      const s = tickNode(node.children[0], r, w, leaf);
      return s === 'running' ? s : s === 'success' ? 'failure' : 'success';
    }
    case 'Succeed': {
      const s = tickNode(node.children[0], r, w, leaf);
      return s === 'running' ? s : 'success';
    }
    default: {
      const s = leaf(node, r, w);
      if (s === 'running') r.active = node.id;
      else delete r.mem[node.id];
      return s;
    }
  }
}

/** Nodes in depth-first order with their depth, for drawing the tree as an outline. */
export function flatten(node: TreeNode, depth = 0, out: { node: TreeNode; depth: number }[] = []) {
  out.push({ node, depth });
  for (const c of node.children) flatten(c, depth + 1, out);
  return out;
}

/** One-line description of a node, such as `WaitFor elevator`. */
export function describe(def: NodeDef): string {
  if (def.label) return def.label;
  const args = (LEAVES[def.kind] ?? []).map((a) => String(def[a]));
  if (def.kind === 'WalkTo' && def.ifBlocked === 'backUp') args.push('(politely)');
  if (def.kind === 'Repeat' && def.times !== undefined) args.push(`${def.times}x`);
  return [def.kind, ...args].join(' ');
}
