import { fnv1aHash } from '../prng.js';
import type { CrdtMetrics, HlcTimestamp, PnCounterOp, ReplicaId } from '../types.js';
import { GCounter, type GCounterState } from './gcounter.js';

export interface PnCounterState {
  readonly positive: GCounterState;
  readonly negative: GCounterState;
}

/**
 * Positive-Negative Counter (PN-Counter) CRDT.
 * Supports both increments and decrements via paired G-Counters,
 * plus idempotent operation deduplication via seen operation IDs.
 */
export class PnCounter {
  private readonly replicaId: ReplicaId;
  private readonly positive: GCounter;
  private readonly negative: GCounter;
  private readonly seenOps = new Set<string>();
  private opCount = 0;

  constructor(replicaId: ReplicaId, initial?: PnCounterState) {
    this.replicaId = replicaId;
    this.positive = new GCounter(replicaId, initial?.positive);
    this.negative = new GCounter(replicaId, initial?.negative);
  }

  localAdd(delta: number, dotCounter: number, hlc: HlcTimestamp): PnCounterOp {
    const op: PnCounterOp = {
      kind: 'counter-delta',
      id: `${this.replicaId}:${dotCounter}`,
      replicaId: this.replicaId,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      delta,
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  applyOp(op: PnCounterOp): boolean {
    if (this.seenOps.has(op.id)) return false;
    this.seenOps.add(op.id);
    this.opCount += 1;

    if (op.delta >= 0) {
      const state = this.positive.getState();
      const updated = (state.counts[op.replicaId] ?? 0) + op.delta;
      this.positive.merge({ counts: { [op.replicaId]: updated } });
    } else {
      const state = this.negative.getState();
      const updated = (state.counts[op.replicaId] ?? 0) + Math.abs(op.delta);
      this.negative.merge({ counts: { [op.replicaId]: updated } });
    }
    return true;
  }

  mergeState(remote: PnCounter | PnCounterState): void {
    const state = remote instanceof PnCounter ? remote.getState() : remote;
    this.positive.merge(state.positive);
    this.negative.merge(state.negative);
  }

  value(): number {
    return this.positive.value() - this.negative.value();
  }

  getState(): PnCounterState {
    return {
      positive: this.positive.getState(),
      negative: this.negative.getState(),
    };
  }

  snapshot(): { value: number; positive: number; negative: number } {
    return {
      value: this.value(),
      positive: this.positive.value(),
      negative: this.negative.value(),
    };
  }

  canonicalHash(): string {
    return fnv1aHash(JSON.stringify(this.getState()));
  }

  metrics(): CrdtMetrics {
    const state = this.getState();
    const entries =
      Object.keys(state.positive.counts).length + Object.keys(state.negative.counts).length;
    return {
      liveEntries: entries,
      tombstones: 0,
      tombstoneRatio: 0,
      totalOps: this.opCount,
      approxBytes: JSON.stringify(state).length,
    };
  }
}
