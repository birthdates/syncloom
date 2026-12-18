import { describe, expect, it } from 'vitest';
import { LwwMap } from '../src/core/crdt/lwwmap';

describe('LwwMap (HLC Last-Write-Wins)', () => {
  it('converges deterministically on concurrent writes with identical wall time', () => {
    const a = new LwwMap('A');
    const b = new LwwMap('B');

    const opA = a.localSet('theme', 'obsidian', 1, { wall: 1000, logical: 0, node: 'A' });
    const opB = b.localSet('theme', 'midnight', 1, { wall: 1000, logical: 0, node: 'B' });

    a.applyOp(opB);
    b.applyOp(opA);

    // node 'B' > node 'A' so 'midnight' deterministically wins
    expect(a.get('theme')).toBe('midnight');
    expect(b.get('theme')).toBe('midnight');
    expect(a.canonicalHash()).toBe(b.canonicalHash());
  });

  it('preserves deletes as tombstones that beat older writes', () => {
    const a = new LwwMap('A');
    const b = new LwwMap('B');

    const olderSet = a.localSet('region', 'us-east', 1, { wall: 100, logical: 0, node: 'A' });
    const newerDel = b.localDelete('region', 1, { wall: 200, logical: 0, node: 'B' });

    // Deliver delete before set
    a.applyOp(newerDel);
    a.applyOp(olderSet);
    expect(a.get('region')).toBeUndefined();
    expect(a.metrics().tombstones).toBe(1);
  });
});
