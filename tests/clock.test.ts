import { describe, expect, it } from 'vitest';
import { compareHlc, formatHlc, HybridLogicalClock, VectorClock } from '../src/core/clock';

describe('VectorClock', () => {
  it('increments, merges, and compares causally ordered clocks', () => {
    const a = new VectorClock();
    const b = new VectorClock();

    a.increment('A');
    expect(VectorClock.compare(a, b)).toBe('after');
    expect(VectorClock.compare(b, a)).toBe('before');

    b.merge(a);
    expect(VectorClock.compare(a, b)).toBe('equal');

    a.increment('A');
    b.increment('B');
    expect(VectorClock.compare(a, b)).toBe('concurrent');
    expect(VectorClock.compare(b, a)).toBe('concurrent');
  });

  it('produces deterministic sorted JSON and formatted string', () => {
    const vc = new VectorClock();
    vc.increment('C');
    vc.increment('A');
    vc.increment('A');
    expect(vc.format()).toBe('{A:2, C:1}');
    expect(vc.sum()).toBe(3);
  });
});

describe('HybridLogicalClock', () => {
  it('maintains strict monotonicity when physical clock stalls', () => {
    const hlc = new HybridLogicalClock('A', () => 1000);
    const t1 = hlc.tick();
    const t2 = hlc.tick();
    const t3 = hlc.tick();

    expect(compareHlc(t1, t2)).toBeLessThan(0);
    expect(compareHlc(t2, t3)).toBeLessThan(0);
    expect(formatHlc(t3)).toBe('1000.2@A');
  });

  it('breaks ties deterministically by replica id', () => {
    const a = { wall: 500, logical: 1, node: 'A' };
    const b = { wall: 500, logical: 1, node: 'B' };
    expect(compareHlc(a, b)).toBeLessThan(0);
    expect(compareHlc(b, a)).toBeGreaterThan(0);
    expect(compareHlc(a, a)).toBe(0);
  });

  it('advances beyond remote timestamp on receive', () => {
    const hlc = new HybridLogicalClock('A', () => 100);
    const local = hlc.tick();
    const remote = { wall: 500, logical: 3, node: 'B' };
    const next = hlc.receive(remote);

    expect(compareHlc(next, local)).toBeGreaterThan(0);
    expect(compareHlc(next, remote)).toBeGreaterThan(0);
  });
});
