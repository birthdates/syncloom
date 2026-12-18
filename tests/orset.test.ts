import { describe, expect, it } from 'vitest';
import { OrSet } from '../src/core/crdt/orset';

describe('OrSet (Observed-Remove Set)', () => {
  it('resolves concurrent add and remove with add-wins semantics', () => {
    const a = new OrSet('A');
    const b = new OrSet('B');

    const add1 = a.localAdd('draft', 1, { wall: 10, logical: 0, node: 'A' });
    b.applyOp(add1);
    expect(b.has('draft')).toBe(true);

    // Concurrent: A removes observed 'draft', B re-adds 'draft' with a new dot
    const rem = a.localRemove('draft', 2, { wall: 20, logical: 0, node: 'A' });
    const add2 = b.localAdd('draft', 1, { wall: 20, logical: 0, node: 'B' });

    a.applyOp(add2);
    b.applyOp(rem);

    expect(a.has('draft')).toBe(true);
    expect(b.has('draft')).toBe(true);
    expect(a.canonicalHash()).toBe(b.canonicalHash());
  });

  it('tracks tombstone dots and handles duplicate deliveries idempotently', () => {
    const a = new OrSet('A');
    const op = a.localAdd('crdt', 1, { wall: 1, logical: 0, node: 'A' });
    expect(a.applyOp(op)).toBe(false);
    a.localRemove('crdt', 2, { wall: 2, logical: 0, node: 'A' });
    expect(a.values()).toEqual([]);
    expect(a.metrics().tombstones).toBe(1);
  });
});
