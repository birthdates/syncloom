import { fnv1aHash } from '../prng.js';
import type { CrdtMetrics, HlcTimestamp, OrSetOp, ReplicaId } from '../types.js';

export interface OrSetState {
  /** Maps element value -> sorted unique dot IDs that added it. */
  readonly added: Record<string, string[]>;
  /** Sorted unique dot IDs that have been observed and removed. */
  readonly removed: string[];
}

/**
 * Observed-Remove Set (OR-Set) with Add-Wins semantics.
 * Concurrent add(x) and remove(x) always resolve to x being present,
 * because remove(x) only tombstones the dot IDs observed by the remover.
 */
export class OrSet {
  private readonly replicaId: ReplicaId;
  private readonly added = new Map<string, Set<string>>();
  private readonly removed = new Set<string>();
  private readonly seenOps = new Set<string>();
  private opCount = 0;

  constructor(replicaId: ReplicaId, initial?: OrSetState) {
    this.replicaId = replicaId;
    if (initial) {
      for (const [val, dots] of Object.entries(initial.added)) {
        this.added.set(val, new Set(dots));
      }
      for (const d of initial.removed) this.removed.add(d);
    }
  }

  localAdd(value: string, dotCounter: number, hlc: HlcTimestamp): OrSetOp {
    const trimmed = value.trim();
    const op: OrSetOp = {
      kind: 'set-add',
      id: `${this.replicaId}:${dotCounter}`,
      replicaId: this.replicaId,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      value: trimmed,
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  localRemove(value: string, dotCounter: number, hlc: HlcTimestamp): OrSetOp {
    const trimmed = value.trim();
    const observed = this.activeDotsFor(trimmed);
    const op: OrSetOp = {
      kind: 'set-remove',
      id: `${this.replicaId}:${dotCounter}`,
      replicaId: this.replicaId,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      value: trimmed,
      observedDots: observed,
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  applyOp(op: OrSetOp): boolean {
    if (this.seenOps.has(op.id)) return false;
    this.seenOps.add(op.id);
    this.opCount += 1;

    if (op.kind === 'set-add') {
      let dots = this.added.get(op.value);
      if (!dots) {
        dots = new Set();
        this.added.set(op.value, dots);
      }
      dots.add(op.id);
    } else {
      for (const dot of op.observedDots) {
        this.removed.add(dot);
      }
    }
    return true;
  }

  mergeState(remote: OrSet | OrSetState): void {
    const state = remote instanceof OrSet ? remote.getState() : remote;
    for (const [val, dots] of Object.entries(state.added)) {
      let target = this.added.get(val);
      if (!target) {
        target = new Set();
        this.added.set(val, target);
      }
      for (const d of dots) target.add(d);
    }
    for (const d of state.removed) {
      this.removed.add(d);
    }
  }

  private activeDotsFor(value: string): string[] {
    const dots = this.added.get(value);
    if (!dots) return [];
    const active: string[] = [];
    for (const d of dots) {
      if (!this.removed.has(d)) active.push(d);
    }
    return active.sort();
  }

  has(value: string): boolean {
    return this.activeDotsFor(value).length > 0;
  }

  values(): string[] {
    const live: string[] = [];
    for (const [val, dots] of this.added.entries()) {
      for (const d of dots) {
        if (!this.removed.has(d)) {
          live.push(val);
          break;
        }
      }
    }
    return live.sort();
  }

  /** Returns active elements with their live dot counts for inspection. */
  entriesWithDots(): Array<{ value: string; dots: string[] }> {
    const out: Array<{ value: string; dots: string[] }> = [];
    for (const val of this.values()) {
      out.push({ value: val, dots: this.activeDotsFor(val) });
    }
    return out;
  }

  getState(): OrSetState {
    const added: Record<string, string[]> = {};
    for (const val of Array.from(this.added.keys()).sort()) {
      const dots = Array.from(this.added.get(val) ?? []).sort();
      if (dots.length > 0) added[val] = dots;
    }
    return {
      added,
      removed: Array.from(this.removed).sort(),
    };
  }

  canonicalHash(): string {
    // Canonical convergence checks logical observable set AND full causal state
    const payload = { values: this.values(), state: this.getState() };
    return fnv1aHash(JSON.stringify(payload));
  }

  metrics(): CrdtMetrics {
    const liveEntries = this.values().length;
    const tombstones = this.removed.size;
    const total = liveEntries + tombstones;
    return {
      liveEntries,
      tombstones,
      tombstoneRatio: total === 0 ? 0 : tombstones / total,
      totalOps: this.opCount,
      approxBytes: JSON.stringify(this.getState()).length,
    };
  }
}
