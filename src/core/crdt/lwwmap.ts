import { compareHlc } from '../clock.js';
import { fnv1aHash } from '../prng.js';
import type { CrdtMetrics, HlcTimestamp, LwwMapOp, ReplicaId } from '../types.js';

export interface LwwMapEntry {
  readonly value: string;
  readonly deleted: boolean;
  readonly hlc: HlcTimestamp;
}

export interface LwwMapState {
  readonly entries: Record<string, LwwMapEntry>;
}

/**
 * Last-Write-Wins Element Map (LWW-Element-Map) with HLC total ordering.
 * Concurrent writes to the same key converge deterministically using
 * (wall time, logical counter, replicaId) lexicographical comparison.
 */
export class LwwMap {
  private readonly replicaId: ReplicaId;
  private readonly entries = new Map<string, LwwMapEntry>();
  private readonly seenOps = new Set<string>();
  private opCount = 0;

  constructor(replicaId: ReplicaId, initial?: LwwMapState) {
    this.replicaId = replicaId;
    if (initial) {
      for (const [k, v] of Object.entries(initial.entries)) {
        this.entries.set(k, v);
      }
    }
  }

  localSet(key: string, value: string, dotCounter: number, hlc: HlcTimestamp): LwwMapOp {
    const op: LwwMapOp = {
      kind: 'map-set',
      id: `${this.replicaId}:${dotCounter}`,
      replicaId: this.replicaId,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      key: key.trim(),
      value,
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  localDelete(key: string, dotCounter: number, hlc: HlcTimestamp): LwwMapOp {
    const op: LwwMapOp = {
      kind: 'map-delete',
      id: `${this.replicaId}:${dotCounter}`,
      replicaId: this.replicaId,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      key: key.trim(),
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  applyOp(op: LwwMapOp): boolean {
    if (this.seenOps.has(op.id)) return false;
    this.seenOps.add(op.id);
    this.opCount += 1;

    const existing = this.entries.get(op.key);
    if (!existing || compareHlc(op.hlc, existing.hlc) > 0) {
      this.entries.set(op.key, {
        value: op.kind === 'map-set' ? op.value : '',
        deleted: op.kind === 'map-delete',
        hlc: op.hlc,
      });
    }
    return true;
  }

  mergeState(remote: LwwMap | LwwMapState): void {
    const state = remote instanceof LwwMap ? remote.getState() : remote;
    for (const [k, remoteEntry] of Object.entries(state.entries)) {
      const existing = this.entries.get(k);
      if (!existing || compareHlc(remoteEntry.hlc, existing.hlc) > 0) {
        this.entries.set(k, remoteEntry);
      }
    }
  }

  get(key: string): string | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.deleted) return undefined;
    return entry.value;
  }

  snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const key of Array.from(this.entries.keys()).sort()) {
      const entry = this.entries.get(key);
      if (entry && !entry.deleted) {
        out[key] = entry.value;
      }
    }
    return out;
  }

  detailedEntries(): Array<{ key: string; entry: LwwMapEntry }> {
    return Array.from(this.entries.keys())
      .sort()
      .map((key) => ({ key, entry: this.entries.get(key) as LwwMapEntry }));
  }

  getState(): LwwMapState {
    const entries: Record<string, LwwMapEntry> = {};
    for (const key of Array.from(this.entries.keys()).sort()) {
      entries[key] = this.entries.get(key) as LwwMapEntry;
    }
    return { entries };
  }

  canonicalHash(): string {
    return fnv1aHash(JSON.stringify(this.getState()));
  }

  metrics(): CrdtMetrics {
    let liveEntries = 0;
    let tombstones = 0;
    for (const e of this.entries.values()) {
      if (e.deleted) tombstones += 1;
      else liveEntries += 1;
    }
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
