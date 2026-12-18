import { describe, expect, it } from 'vitest';
import { GCounter } from '../src/core/crdt/gcounter';
import { PnCounter } from '../src/core/crdt/pncounter';

describe('GCounter lattice laws', () => {
  it('satisfies commutativity, associativity, and idempotence', () => {
    const a = new GCounter('A');
    const b = new GCounter('B');
    const c = new GCounter('C');

    a.increment(3);
    b.increment(5);
    c.increment(2);

    // Commutativity: a ⊔ b == b ⊔ a
    const ab = new GCounter('X', a.getState());
    ab.merge(b);
    const ba = new GCounter('Y', b.getState());
    ba.merge(a);
    expect(ab.getState()).toEqual(ba.getState());
    expect(ab.value()).toBe(8);

    // Idempotence: a ⊔ a == a
    const aa = new GCounter('A', a.getState());
    aa.merge(a);
    expect(aa.getState()).toEqual(a.getState());

    // Associativity: (a ⊔ b) ⊔ c == a ⊔ (b ⊔ c)
    const abC = new GCounter('X', ab.getState());
    abC.merge(c);

    const bc = new GCounter('Y', b.getState());
    bc.merge(c);
    const aBc = new GCounter('Z', a.getState());
    aBc.merge(bc);
    expect(abC.getState()).toEqual(aBc.getState());
    expect(abC.value()).toBe(10);
  });
});

describe('PnCounter', () => {
  it('deduplicates replayed operations and merges increments/decrements', () => {
    const a = new PnCounter('A');
    const b = new PnCounter('B');

    const op1 = a.localAdd(10, 1, { wall: 1, logical: 0, node: 'A' });
    const op2 = b.localAdd(-4, 1, { wall: 2, logical: 0, node: 'B' });

    expect(a.applyOp(op1)).toBe(false); // duplicate ignored
    a.applyOp(op2);
    b.applyOp(op1);

    expect(a.value()).toBe(6);
    expect(b.value()).toBe(6);
    expect(a.canonicalHash()).toBe(b.canonicalHash());
  });
});
