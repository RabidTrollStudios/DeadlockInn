import { describe, expect, it } from 'vitest';
import { describe as describeNode, flatten, loadTree, tickNode, validateTree, type LeafRunner } from '../../src/sim/bt';
import { TREES } from '../../src/sim/trees';
import type { NodeDef, Status } from '../../src/sim/types';
import { createWorld } from '../../src/sim/world';

/** A leaf runner driven by a script: each `Fake` leaf returns its next scripted status. */
function scripted(script: Record<string, Status[]>, calls: string[]): LeafRunner {
  return (node) => {
    const name = String(node.def.name);
    calls.push(name);
    const list = script[name];
    return list.length > 1 ? list.shift()! : list[0];
  };
}

const fake = (name: string): NodeDef => ({ kind: 'Fake', name });

function harness(def: NodeDef, script: Record<string, Status[]>) {
  const world = createWorld('standoff', 1);
  const robot = world.robots[0];
  robot.tree = loadTree(def);
  robot.mem = {};
  const calls: string[] = [];
  const leaf = scripted(script, calls);
  return {
    calls,
    tick: () => {
      const s = tickNode(robot.tree, robot, world, leaf);
      world.tick++;
      return s;
    },
  };
}

describe('behavior tree runtime', () => {
  it('a sequence resumes at its running child instead of starting over', () => {
    const h = harness({ kind: 'Sequence', children: [fake('a'), fake('b'), fake('c')] }, { a: ['success'], b: ['running', 'running', 'success'], c: ['success'] });
    expect(h.tick()).toBe('running');
    expect(h.tick()).toBe('running');
    expect(h.tick()).toBe('success');
    expect(h.calls).toEqual(['a', 'b', 'b', 'b', 'c']);
  });

  it('a sequence stops at the first failure and starts over next time', () => {
    const h = harness({ kind: 'Sequence', children: [fake('a'), fake('b')] }, { a: ['success'], b: ['failure'] });
    expect(h.tick()).toBe('failure');
    expect(h.tick()).toBe('failure');
    expect(h.calls).toEqual(['a', 'b', 'a', 'b']);
  });

  it('a selector tries children until one succeeds', () => {
    const h = harness({ kind: 'Selector', children: [fake('a'), fake('b'), fake('c')] }, { a: ['failure'], b: ['success'], c: ['success'] });
    expect(h.tick()).toBe('success');
    expect(h.calls).toEqual(['a', 'b']);
  });

  it('a selector fails when every child fails', () => {
    const h = harness({ kind: 'Selector', children: [fake('a'), fake('b')] }, { a: ['failure'], b: ['failure'] });
    expect(h.tick()).toBe('failure');
  });

  it('repeat runs its child at most once per tick, forever unless given times', () => {
    const h = harness({ kind: 'Repeat', child: fake('a') }, { a: ['success'] });
    for (let i = 0; i < 5; i++) expect(h.tick()).toBe('running');
    expect(h.calls).toHaveLength(5);
    const twice = harness({ kind: 'Repeat', times: 2, child: fake('a') }, { a: ['success'] });
    expect(twice.tick()).toBe('running');
    expect(twice.tick()).toBe('success');
  });

  it('invert swaps results and succeed always succeeds', () => {
    expect(harness({ kind: 'Invert', child: fake('a') }, { a: ['failure'] }).tick()).toBe('success');
    expect(harness({ kind: 'Invert', child: fake('a') }, { a: ['running'] }).tick()).toBe('running');
    expect(harness({ kind: 'Succeed', child: fake('a') }, { a: ['failure'] }).tick()).toBe('success');
  });

  it('numbers nodes depth first', () => {
    const tree = loadTree({ kind: 'Sequence', children: [{ kind: 'Repeat', child: fake('a') }, fake('b')] });
    expect(flatten(tree).map((n) => [n.node.id, n.depth])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 1],
    ]);
  });
});

describe('tree definitions', () => {
  it('every shipped tree is valid', () => {
    for (const [name, def] of Object.entries(TREES)) expect(validateTree(def), name).toEqual([]);
  });

  it('every shipped tree survives a JSON round trip unchanged', () => {
    for (const def of Object.values(TREES)) expect(JSON.parse(JSON.stringify(def))).toEqual(def);
  });

  it('reports what is wrong with a broken tree', () => {
    const errors = validateTree({ kind: 'Sequence', children: [{ kind: 'WaitFor' }, { kind: 'Dance' }, { kind: 'Repeat' }] });
    expect(errors).toEqual(['root.0 (WaitFor): missing "thing"', 'root.1 (Dance): unknown kind', 'root.2 (Repeat): needs a child']);
    expect(validateTree({ kind: 'Selector', children: [] })).toEqual(['root (Selector): needs children']);
  });

  it('describes nodes in one line', () => {
    expect(describeNode({ kind: 'WaitFor', thing: 'cart' })).toBe('WaitFor cart');
    expect(describeNode({ kind: 'WalkTo', to: 'cafe', ifBlocked: 'backUp' })).toBe('WalkTo cafe (politely)');
    expect(describeNode({ kind: 'Sequence', label: 'Do stuff', children: [] })).toBe('Do stuff');
  });
});
