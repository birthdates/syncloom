import type { HlcTimestamp, PartialOrder, ReplicaId, VectorClockMap } from './types.js';

/**
 * Vector Clock implementation supporting causal increment,
 * join-semilattice merge, and strict partial-order comparison.
 */
export class VectorClock {
  private readonly entries: Map<ReplicaId, number>;

  constructor(initial?: VectorClockMap | Map<ReplicaId, number>) {
    this.entries = new Map();
    if (initial instanceof Map) {
      for (const [k, v] of initial.entries()) {
        if (v > 0) this.entries.set(k, v);
      }
    } else if (initial) {
      for (const [k, v] of Object.entries(initial)) {
        if (v > 0) this.entries.set(k, v);
      }
    }
  }

  get(replicaId: ReplicaId): number {
    return this.entries.get(replicaId) ?? 0;
  }

  increment(replicaId: ReplicaId): number {
    const next = this.get(replicaId) + 1;
    this.entries.set(replicaId, next);
    return next;
  }

  merge(other: VectorClock | VectorClockMap): void {
    const pairs =
      other instanceof VectorClock ? other.entries.entries() : Object.entries(other);
    for (const [k, v] of pairs) {
      const current = this.entries.get(k) ?? 0;
      if (v > current) {
        this.entries.set(k, v);
      }
    }
  }

  clone(): VectorClock {
    return new VectorClock(this.entries);
  }

  toJSON(): VectorClockMap {
    const out: VectorClockMap = {};
    const keys = Array.from(this.entries.keys()).sort();
    for (const k of keys) {
      out[k] = this.entries.get(k) ?? 0;
    }
    return out;
  }

  sum(): number {
    let total = 0;
    for (const v of this.entries.values()) total += v;
    return total;
  }

  format(): string {
    const keys = Array.from(this.entries.keys()).sort();
    if (keys.length === 0) return '{}';
    return `{${keys.map((k) => `${k}:${this.entries.get(k)}`).join(', ')}}`;
  }

  static compare(
    a: VectorClock | VectorClockMap,
    b: VectorClock | VectorClockMap
  ): PartialOrder {
    const mapA = a instanceof VectorClock ? a.toJSON() : a;
    const mapB = b instanceof VectorClock ? b.toJSON() : b;
    const keys = new Set([...Object.keys(mapA), ...Object.keys(mapB)]);

    let aLess = false;
    let bLess = false;
    for (const k of keys) {
      const va = mapA[k] ?? 0;
      const vb = mapB[k] ?? 0;
      if (va < vb) aLess = true;
      if (va > vb) bLess = true;
      if (aLess && bLess) return 'concurrent';
    }
    if (aLess && !bLess) return 'before';
    if (bLess && !aLess) return 'after';
    return 'equal';
  }
}

/**
 * Total-order comparator for Hybrid Logical Clock timestamps.
 * Returns <0 if a < b, 0 if equal, >0 if a > b.
 */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): number {
  if (a.wall !== b.wall) return a.wall - b.wall;
  if (a.logical !== b.logical) return a.logical - b.logical;
  if (a.node < b.node) return -1;
  if (a.node > b.node) return 1;
  return 0;
}

export function formatHlc(hlc: HlcTimestamp): string {
  return `${hlc.wall}.${hlc.logical}@${hlc.node}`;
}

/**
 * Hybrid Logical Clock (Kulkarni et al., 2014).
 * Combines physical wall time with logical monotonicity and deterministic
 * replica-ID tie-breaking for total ordering of concurrent events.
 */
export class HybridLogicalClock {
  private wall: number;
  private logical: number;
  private readonly node: ReplicaId;
  private nowFn: () => number;

  constructor(node: ReplicaId, nowFn: () => number = () => 1000) {
    this.node = node;
    this.nowFn = nowFn;
    this.wall = 0;
    this.logical = 0;
  }

  /** Advance clock on a local event. */
  tick(): HlcTimestamp {
    const pt = this.nowFn();
    if (pt > this.wall) {
      this.wall = pt;
      this.logical = 0;
    } else {
      this.logical += 1;
    }
    return this.current();
  }

  /** Advance clock on receiving a remote message timestamp. */
  receive(remote: HlcTimestamp): HlcTimestamp {
    const pt = this.nowFn();
    const prevWall = this.wall;
    const maxWall = Math.max(prevWall, remote.wall, pt);

    if (maxWall === prevWall && maxWall === remote.wall) {
      this.logical = Math.max(this.logical, remote.logical) + 1;
    } else if (maxWall === prevWall) {
      this.logical += 1;
    } else if (maxWall === remote.wall) {
      this.logical = remote.logical + 1;
    } else {
      this.logical = 0;
    }
    this.wall = maxWall;
    return this.current();
  }

  current(): HlcTimestamp {
    return { wall: this.wall, logical: this.logical, node: this.node };
  }

  setNowFn(fn: () => number): void {
    this.nowFn = fn;
  }
}
