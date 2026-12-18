import { fnv1aHash } from '../prng.js';
import type { CrdtMetrics, HlcTimestamp, ReplicaId, RgaOp } from '../types.js';

export interface RgaNode {
  readonly id: string;
  readonly replicaId: ReplicaId;
  readonly clock: number;
  readonly char: string;
  readonly originLeft: string | null;
  readonly originRight: string | null;
  readonly hlc: HlcTimestamp;
  deleted: boolean;
}

export interface RgaState {
  readonly nodes: RgaNode[];
}

function compareNodeIds(a: { clock: number; replicaId: string }, b: { clock: number; replicaId: string }): number {
  if (a.clock !== b.clock) return b.clock - a.clock; // Higher Lamport clock first (left)
  if (a.replicaId < b.replicaId) return 1;          // Tie-break deterministically
  if (a.replicaId > b.replicaId) return -1;
  return 0;
}

/**
 * RGA / FugueMax-inspired Sequence CRDT for collaborative plain text.
 *
 * Guarantees Strong Eventual Consistency (SEC) under arbitrary message
 * reordering, duplication, and concurrent edits:
 * - Out-of-order inserts wait in a pending buffer until their originLeft exists.
 * - Out-of-order deletes wait in a pending buffer until their target exists.
 * - Concurrent inserts at the same position are totally ordered by
 *   (Lamport clock DESC, replicaId DESC), avoiding arbitrary interleaving.
 */
export class RgaSequence {
  private readonly replicaId: ReplicaId;
  private nodes: RgaNode[] = [];
  private readonly byId = new Map<string, RgaNode>();
  private readonly pendingInserts = new Map<string, Extract<RgaOp, { kind: 'rga-insert' }>>();
  private readonly pendingDeletes = new Set<string>();
  private readonly seenOps = new Set<string>();
  private maxClock = 0;
  private opCount = 0;

  constructor(replicaId: ReplicaId, initial?: RgaState) {
    this.replicaId = replicaId;
    if (initial) {
      for (const node of initial.nodes) {
        this.insertInternal({ ...node });
        if (node.clock > this.maxClock) this.maxClock = node.clock;
      }
    }
  }

  localInsert(index: number, char: string, dotCounter: number, hlc: HlcTimestamp): RgaOp {
    const visible = this.visibleNodes();
    const clamped = Math.max(0, Math.min(index, visible.length));
    const originLeft = clamped > 0 ? (visible[clamped - 1]?.id ?? null) : null;
    const originRight = clamped < visible.length ? (visible[clamped]?.id ?? null) : null;

    this.maxClock += 1;
    const clock = this.maxClock;
    const id = `${this.replicaId}:${clock}`;

    const op: RgaOp = {
      kind: 'rga-insert',
      id,
      replicaId: this.replicaId,
      clock,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      char,
      originLeft,
      originRight,
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  localDelete(index: number, dotCounter: number, hlc: HlcTimestamp): RgaOp | null {
    const visible = this.visibleNodes();
    if (index < 0 || index >= visible.length) return null;
    const target = visible[index];
    if (!target) return null;

    this.maxClock += 1;
    const op: RgaOp = {
      kind: 'rga-delete',
      id: `${this.replicaId}:${this.maxClock}:del`,
      replicaId: this.replicaId,
      clock: this.maxClock,
      dot: { replicaId: this.replicaId, counter: dotCounter },
      targetId: target.id,
      hlc,
    };
    this.applyOp(op);
    return op;
  }

  applyOp(op: RgaOp): boolean {
    if (this.seenOps.has(op.id)) return false;
    this.seenOps.add(op.id);
    this.opCount += 1;
    if (op.clock > this.maxClock) this.maxClock = op.clock;

    if (op.kind === 'rga-insert') {
      if (this.byId.has(op.id)) return false;
      if (op.originLeft !== null && !this.byId.has(op.originLeft)) {
        this.pendingInserts.set(op.id, op);
        return true;
      }
      this.insertInternal({
        id: op.id,
        replicaId: op.replicaId,
        clock: op.clock,
        char: op.char,
        originLeft: op.originLeft,
        originRight: op.originRight,
        hlc: op.hlc,
        deleted: this.pendingDeletes.has(op.id),
      });
      this.pendingDeletes.delete(op.id);
      this.flushPending();
      return true;
    }

    // Delete op
    const target = this.byId.get(op.targetId);
    if (target) {
      target.deleted = true;
    } else {
      this.pendingDeletes.add(op.targetId);
    }
    return true;
  }

  private insertInternal(node: RgaNode): void {
    if (this.byId.has(node.id)) return;
    this.byId.set(node.id, node);
    this.rebuildOrder();
  }

  /**
   * Canonical RGA tree pre-order DFS linearization.
   *
   * Each node's parent is its `originLeft` (or ROOT when null).
   * Siblings sharing the same parent are sorted strictly by
   * `(clock DESC, replicaId DESC)`. Because pre-order DFS over a
   * deterministically sorted causal tree is a pure function of the
   * node set, every replica converges to the exact same sequence
   * regardless of message delivery order, duplication, or partitions.
   */
  private rebuildOrder(): void {
    const ROOT_KEY = '__ROOT__';
    const children = new Map<string, RgaNode[]>();

    for (const node of this.byId.values()) {
      const parentKey =
        node.originLeft !== null && this.byId.has(node.originLeft)
          ? node.originLeft
          : ROOT_KEY;
      let list = children.get(parentKey);
      if (!list) {
        list = [];
        children.set(parentKey, list);
      }
      list.push(node);
    }

    for (const list of children.values()) {
      list.sort(compareNodeIds);
    }

    const ordered: RgaNode[] = [];
    const stack: RgaNode[] = [];
    const roots = children.get(ROOT_KEY) ?? [];
    for (let i = roots.length - 1; i >= 0; i--) {
      stack.push(roots[i] as RgaNode);
    }

    while (stack.length > 0) {
      const current = stack.pop() as RgaNode;
      ordered.push(current);
      const kids = children.get(current.id);
      if (kids) {
        for (let i = kids.length - 1; i >= 0; i--) {
          stack.push(kids[i] as RgaNode);
        }
      }
    }

    this.nodes = ordered;
  }

  private flushPending(): void {
    let progressed = true;
    while (progressed && this.pendingInserts.size > 0) {
      progressed = false;
      for (const [id, op] of this.pendingInserts.entries()) {
        if (op.originLeft === null || this.byId.has(op.originLeft)) {
          this.pendingInserts.delete(id);
          this.insertInternal({
            id: op.id,
            replicaId: op.replicaId,
            clock: op.clock,
            char: op.char,
            originLeft: op.originLeft,
            originRight: op.originRight,
            hlc: op.hlc,
            deleted: this.pendingDeletes.has(op.id),
          });
          this.pendingDeletes.delete(op.id);
          progressed = true;
        }
      }
    }
  }

  mergeState(remote: RgaSequence | RgaState): void {
    const state = remote instanceof RgaSequence ? remote.getState() : remote;
    // Apply inserts respecting originLeft dependencies
    const remaining = new Map<string, RgaNode>();
    for (const node of state.nodes) {
      const existing = this.byId.get(node.id);
      if (existing) {
        if (node.deleted) existing.deleted = true;
      } else {
        remaining.set(node.id, node);
      }
      if (node.clock > this.maxClock) this.maxClock = node.clock;
    }

    let progressed = true;
    while (progressed && remaining.size > 0) {
      progressed = false;
      for (const [id, node] of remaining.entries()) {
        if (node.originLeft === null || this.byId.has(node.originLeft)) {
          remaining.delete(id);
          this.insertInternal({
            ...node,
            deleted: node.deleted || this.pendingDeletes.has(id),
          });
          this.pendingDeletes.delete(id);
          progressed = true;
        }
      }
    }
    this.flushPending();
  }

  visibleNodes(): RgaNode[] {
    return this.nodes.filter((n) => !n.deleted);
  }

  allNodes(): RgaNode[] {
    return this.nodes.slice();
  }

  text(): string {
    let out = '';
    for (const n of this.nodes) {
      if (!n.deleted) out += n.char;
    }
    return out;
  }

  getState(): RgaState {
    return {
      nodes: this.nodes.map((n) => ({ ...n })),
    };
  }

  canonicalHash(): string {
    // Include visible text and ordered node IDs + tombstone bits
    const compact = this.nodes.map((n) => `${n.id}:${n.char}:${n.deleted ? 1 : 0}`).join('|');
    return fnv1aHash(`${this.text()}#${compact}`);
  }

  metrics(): CrdtMetrics {
    let liveEntries = 0;
    let tombstones = 0;
    for (const n of this.nodes) {
      if (n.deleted) tombstones += 1;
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
