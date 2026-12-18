import { describe, expect, it } from 'vitest';
import { RgaSequence } from '../src/core/crdt/rga';

describe('RgaSequence (Collaborative Text CRDT)', () => {
  it('converges on concurrent inserts at the exact same position', () => {
    const a = new RgaSequence('A');
    const b = new RgaSequence('B');

    const seed = a.localInsert(0, 'X', 1, { wall: 1, logical: 0, node: 'A' });
    b.applyOp(seed);

    const opA = a.localInsert(1, 'A', 2, { wall: 2, logical: 0, node: 'A' });
    const opB = b.localInsert(1, 'B', 2, { wall: 2, logical: 0, node: 'B' });

    a.applyOp(opB);
    b.applyOp(opA);

    expect(a.text()).toBe(b.text());
    expect(a.canonicalHash()).toBe(b.canonicalHash());
  });

  it('buffers out-of-order inserts and deletes until originLeft arrives', () => {
    const src = new RgaSequence('A');
    const op1 = src.localInsert(0, 'h', 1, { wall: 1, logical: 0, node: 'A' });
    const op2 = src.localInsert(1, 'i', 2, { wall: 2, logical: 0, node: 'A' });
    const op3 = src.localInsert(2, '!', 3, { wall: 3, logical: 0, node: 'A' });
    const del = src.localDelete(0, 4, { wall: 4, logical: 0, node: 'A' })!;

    const dst = new RgaSequence('B');
    // Deliver strictly backwards!
    dst.applyOp(del);
    dst.applyOp(op3);
    dst.applyOp(op2);
    dst.applyOp(op1);

    expect(dst.text()).toBe('i!');
    expect(src.text()).toBe('i!');
    expect(dst.canonicalHash()).toBe(src.canonicalHash());
    expect(dst.metrics().tombstones).toBe(1);
  });
});
