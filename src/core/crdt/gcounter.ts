import { fnv1aHash } from '../prng.js';
import type { CrdtMetrics, ReplicaId } from '../types.js';

export interface GCounterState {
  readonly counts: Record<ReplicaId, number>;
}

/**
 * State-based Grow-Only Counter (G-Counter) CvRDT.
 * Forms a bounded join-semilattice under pointwise max.
 */
export class GCounter {
  private readonly replicaId: ReplicaId;
  private readonly counts = new Map<ReplicaId, number>();
  private opCount = 0;

  constructor(replicaId: ReplicaId, initial?: GCounterState) {
    this.replicaId = replicaId;
    if (initial) {
      for (const [k, v] of Object.entries(initial.counts)) {
        if (v > 0) this.counts.set(k, v);
      }
    }
  }

  increment(amount = 1): number {
    if (amount < 0) {
      throw new Error('GCounter only supports non-negative increments');
    }
    const next = (this.counts.get(this.replicaId) ?? 0) + amount;
    this.counts.set(this.replicaId, next);
    this.opCount += 1;
    return this.value();
  }

  value(): number {
    let sum = 0;
    for (const v of this.counts.values()) sum += v;
    return sum;
  }

  merge(other: GCounter | GCounterState): void {
    const map = other instanceof GCounter ? other.getState().counts : other.counts;
    for (const [k, v] of Object.entries(map)) {
      const current = this.counts.get(k) ?? 0;
      if (v > current) this.counts.set(k, v);
    }
  }

  getState(): GCounterState {
    const counts: Record<ReplicaId, number> = {};
    for (const key of Array.from(this.counts.keys()).sort()) {
      counts[key] = this.counts.get(key) ?? 0;
    }
    return { counts };
  }

  canonicalHash(): string {
    return fnv1aHash(JSON.stringify(this.getState()));
  }

  metrics(): CrdtMetrics {
    const json = JSON.stringify(this.getState());
    return {
      liveEntries: this.counts.size,
      tombstones: 0,
      tombstoneRatio: 0,
      totalOps: this.opCount,
      approxBytes: json.length,
    };
  }
}
