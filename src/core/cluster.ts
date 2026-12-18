import { HybridLogicalClock, VectorClock } from './clock.js';
import { LwwMap, type LwwMapState } from './crdt/lwwmap.js';
import { OrSet, type OrSetState } from './crdt/orset.js';
import { PnCounter, type PnCounterState } from './crdt/pncounter.js';
import { RgaSequence, type RgaState } from './crdt/rga.js';
import { SeededRng } from './prng.js';
import type {
  ConvergenceReport,
  CrdtKind,
  CrdtMetrics,
  CrdtOp,
  DagNode,
  FaultConfig,
  ReplicaId,
  ReplicaInfo,
  SerializedCrdtState,
  SyncMessage,
  TraceEvent,
} from './types.js';

type ReplicaStore =
  | { kind: 'rga'; impl: RgaSequence }
  | { kind: 'lww-map'; impl: LwwMap }
  | { kind: 'or-set'; impl: OrSet }
  | { kind: 'pn-counter'; impl: PnCounter };

export interface ReplicaNode {
  info: ReplicaInfo;
  clock: VectorClock;
  hlc: HybridLogicalClock;
  store: ReplicaStore;
  lastOpId: string | null;
  dotCounter: number;
}

export const DEFAULT_REPLICAS: readonly Omit<ReplicaInfo, 'online'>[] = [
  { id: 'A', name: 'Replica A', color: '#6366f1', region: 'us-east' },
  { id: 'B', name: 'Replica B', color: '#10b981', region: 'eu-west' },
  { id: 'C', name: 'Replica C', color: '#f59e0b', region: 'ap-south' },
];

export const EXTRA_REPLICAS: readonly Omit<ReplicaInfo, 'online'>[] = [
  { id: 'D', name: 'Replica D', color: '#ec4899', region: 'us-west' },
  { id: 'E', name: 'Replica E', color: '#06b6d4', region: 'sa-east' },
];

function createStore(kind: CrdtKind, replicaId: ReplicaId): ReplicaStore {
  switch (kind) {
    case 'rga':
      return { kind: 'rga', impl: new RgaSequence(replicaId) };
    case 'lww-map':
      return { kind: 'lww-map', impl: new LwwMap(replicaId) };
    case 'or-set':
      return { kind: 'or-set', impl: new OrSet(replicaId) };
    case 'pn-counter':
      return { kind: 'pn-counter', impl: new PnCounter(replicaId) };
  }
}

function summarizeOp(op: CrdtOp): string {
  switch (op.kind) {
    case 'rga-insert':
      return `INS '${op.char === ' ' ? '␣' : op.char}' @ ${op.originLeft ?? 'ROOT'}`;
    case 'rga-delete':
      return `DEL ${op.targetId}`;
    case 'map-set':
      return `SET ${op.key}=${op.value}`;
    case 'map-delete':
      return `DEL ${op.key}`;
    case 'set-add':
      return `ADD "${op.value}"`;
    case 'set-remove':
      return `REM "${op.value}" (${op.observedDots.length} dots)`;
    case 'counter-delta':
      return op.delta >= 0 ? `INC +${op.delta}` : `DEC ${op.delta}`;
  }
}

function shortOpLabel(op: CrdtOp): string {
  switch (op.kind) {
    case 'rga-insert':
      return `+'${op.char === ' ' ? '␣' : op.char}'`;
    case 'rga-delete':
      return `-${op.targetId.split(':')[1] ?? 'x'}`;
    case 'map-set':
      return `${op.key}=${op.value}`;
    case 'map-delete':
      return `del ${op.key}`;
    case 'set-add':
      return `+${op.value}`;
    case 'set-remove':
      return `-${op.value}`;
    case 'counter-delta':
      return op.delta >= 0 ? `+${op.delta}` : `${op.delta}`;
  }
}

function edgeKey(a: ReplicaId, b: ReplicaId): string {
  return `${a}->${b}`;
}

export interface ClusterSnapshot {
  tick: number;
  kind: CrdtKind;
  replicas: Array<{
    info: ReplicaInfo;
    vectorClock: Record<ReplicaId, number>;
    hlc: { wall: number; logical: number; node: ReplicaId };
    hash: string;
    metrics: CrdtMetrics;
    text?: string;
    mapEntries?: ReturnType<LwwMap['detailedEntries']>;
    setEntries?: ReturnType<OrSet['entriesWithDots']>;
    counter?: ReturnType<PnCounter['snapshot']>;
    rgaNodes?: ReturnType<RgaSequence['allNodes']>;
  }>;
  messages: SyncMessage[];
  blockedEdges: string[];
  trace: TraceEvent[];
  dag: DagNode[];
  convergence: ConvergenceReport;
  faults: FaultConfig;
}

/**
 * Deterministic multi-replica CRDT simulation engine.
 * Models directed network partitions, packet drop, duplication,
 * reordering jitter, offline replicas, causal DAG history, and
 * full-state anti-entropy sync.
 */
export class SyncCluster {
  readonly kind: CrdtKind;
  readonly replicas = new Map<ReplicaId, ReplicaNode>();
  private readonly replicaOrder: ReplicaId[] = [];
  private readonly blockedEdges = new Set<string>();
  private readonly messages: SyncMessage[] = [];
  private readonly trace: TraceEvent[] = [];
  private readonly dagNodes: DagNode[] = [];
  private readonly rng: SeededRng;
  private tickCount = 0;
  private msgSeq = 0;
  private traceSeq = 0;
  private simWallTime = 1000;

  faults: FaultConfig = {
    dropRate: 0,
    duplicateRate: 0,
    reorderJitter: 0,
    autoDeliver: false,
  };

  constructor(
    kind: CrdtKind,
    replicaCount = 3,
    seed = 42,
    faults?: Partial<FaultConfig>
  ) {
    this.kind = kind;
    this.rng = new SeededRng(seed);
    if (faults) {
      this.faults = { ...this.faults, ...faults };
    }

    const pool = [...DEFAULT_REPLICAS, ...EXTRA_REPLICAS];
    const count = Math.max(2, Math.min(pool.length, replicaCount));
    for (let i = 0; i < count; i++) {
      const def = pool[i] as Omit<ReplicaInfo, 'online'>;
      this.addReplica(def);
    }
  }

  private addReplica(def: Omit<ReplicaInfo, 'online'>): void {
    const hlc = new HybridLogicalClock(def.id, () => this.simWallTime);
    const node: ReplicaNode = {
      info: { ...def, online: true },
      clock: new VectorClock(),
      hlc,
      store: createStore(this.kind, def.id),
      lastOpId: null,
      dotCounter: 0,
    };
    this.replicas.set(def.id, node);
    this.replicaOrder.push(def.id);
  }

  getReplicaIds(): ReplicaId[] {
    return this.replicaOrder.slice();
  }

  getReplica(id: ReplicaId): ReplicaNode {
    const node = this.replicas.get(id);
    if (!node) throw new Error(`Unknown replica: ${id}`);
    return node;
  }

  setFaults(patch: Partial<FaultConfig>): void {
    this.faults = { ...this.faults, ...patch };
  }

  /** Advance simulated wall clock by delta ticks. */
  stepClock(ticks = 1): void {
    this.tickCount += ticks;
    this.simWallTime += ticks * 10;
  }

  // --- Network Topology Controls ---

  isLinkBlocked(from: ReplicaId, to: ReplicaId): boolean {
    return this.blockedEdges.has(edgeKey(from, to));
  }

  setLinkBlocked(from: ReplicaId, to: ReplicaId, blocked: boolean, symmetric = true): void {
    if (from === to) return;
    const keys = symmetric ? [edgeKey(from, to), edgeKey(to, from)] : [edgeKey(from, to)];
    for (const k of keys) {
      if (blocked) this.blockedEdges.add(k);
      else this.blockedEdges.delete(k);
    }
    this.pushTrace({
      type: blocked ? 'partition' : 'heal',
      from,
      to,
      detail: blocked
        ? `Partitioned ${from} ${symmetric ? '↔' : '→'} ${to}`
        : `Healed link ${from} ${symmetric ? '↔' : '→'} ${to}`,
    });
  }

  toggleLink(from: ReplicaId, to: ReplicaId, symmetric = true): void {
    const next = !this.isLinkBlocked(from, to);
    this.setLinkBlocked(from, to, next, symmetric);
  }

  partitionAll(): void {
    for (let i = 0; i < this.replicaOrder.length; i++) {
      for (let j = i + 1; j < this.replicaOrder.length; j++) {
        const a = this.replicaOrder[i] as ReplicaId;
        const b = this.replicaOrder[j] as ReplicaId;
        this.blockedEdges.add(edgeKey(a, b));
        this.blockedEdges.add(edgeKey(b, a));
      }
    }
    this.pushTrace({
      type: 'partition',
      from: 'CLUSTER',
      detail: 'Isolated all replicas (total network split)',
    });
  }

  healAll(): void {
    this.blockedEdges.clear();
    for (const node of this.replicas.values()) {
      node.info.online = true;
    }
    this.pushTrace({
      type: 'heal',
      from: 'CLUSTER',
      detail: 'Healed all partitions and brought all replicas online',
    });
  }

  setReplicaOnline(id: ReplicaId, online: boolean): void {
    const node = this.getReplica(id);
    if (node.info.online === online) return;
    node.info.online = online;
    this.pushTrace({
      type: online ? 'online' : 'offline',
      from: id,
      detail: online ? `${id} reconnected` : `${id} went offline`,
    });
  }

  // --- Local Mutations ---

  private recordLocalOp(node: ReplicaNode, op: CrdtOp): void {
    this.stepClock(1);
    const parentIds = node.lastOpId ? [node.lastOpId] : [];
    node.lastOpId = op.id;

    this.dagNodes.push({
      id: op.id,
      replicaId: node.info.id,
      lamport: node.clock.sum(),
      dot: op.dot,
      parents: parentIds,
      label: shortOpLabel(op),
      kind: op.kind,
      hlc: op.hlc,
      vectorClock: node.clock.toJSON(),
      tick: this.tickCount,
    });

    this.pushTrace({
      type: 'local-op',
      from: node.info.id,
      detail: summarizeOp(op),
      hlc: op.hlc,
    });

    this.broadcastOp(node, op);
  }

  insertChar(replicaId: ReplicaId, index: number, char: string): CrdtOp {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'rga') throw new Error('Cluster is not in RGA mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localInsert(index, char, node.dotCounter, hlc);
    this.recordLocalOp(node, op);
    return op;
  }

  insertText(replicaId: ReplicaId, index: number, text: string): CrdtOp[] {
    const ops: CrdtOp[] = [];
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch !== undefined) {
        ops.push(this.insertChar(replicaId, index + i, ch));
      }
    }
    return ops;
  }

  deleteChar(replicaId: ReplicaId, index: number): CrdtOp | null {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'rga') throw new Error('Cluster is not in RGA mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localDelete(index, node.dotCounter, hlc);
    if (op) this.recordLocalOp(node, op);
    return op;
  }

  setMapKey(replicaId: ReplicaId, key: string, value: string): CrdtOp {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'lww-map') throw new Error('Cluster is not in LWW-Map mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localSet(key, value, node.dotCounter, hlc);
    this.recordLocalOp(node, op);
    return op;
  }

  deleteMapKey(replicaId: ReplicaId, key: string): CrdtOp {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'lww-map') throw new Error('Cluster is not in LWW-Map mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localDelete(key, node.dotCounter, hlc);
    this.recordLocalOp(node, op);
    return op;
  }

  addSetItem(replicaId: ReplicaId, value: string): CrdtOp {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'or-set') throw new Error('Cluster is not in OR-Set mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localAdd(value, node.dotCounter, hlc);
    this.recordLocalOp(node, op);
    return op;
  }

  removeSetItem(replicaId: ReplicaId, value: string): CrdtOp {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'or-set') throw new Error('Cluster is not in OR-Set mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localRemove(value, node.dotCounter, hlc);
    this.recordLocalOp(node, op);
    return op;
  }

  addCounter(replicaId: ReplicaId, delta: number): CrdtOp {
    const node = this.getReplica(replicaId);
    if (node.store.kind !== 'pn-counter') throw new Error('Cluster is not in PN-Counter mode');
    node.clock.increment(replicaId);
    node.dotCounter += 1;
    const hlc = node.hlc.tick();
    const op = node.store.impl.localAdd(delta, node.dotCounter, hlc);
    this.recordLocalOp(node, op);
    return op;
  }

  // --- Messaging & Anti-Entropy Sync ---

  private broadcastOp(sender: ReplicaNode, op: CrdtOp): void {
    const senderId = sender.info.id;
    for (const targetId of this.replicaOrder) {
      if (targetId === senderId) continue;
      const target = this.getReplica(targetId);
      const blocked =
        !sender.info.online || !target.info.online || this.isLinkBlocked(senderId, targetId);

      const jitter =
        this.faults.reorderJitter > 0 ? this.rng.int(0, this.faults.reorderJitter) : 0;

      const msg: SyncMessage = {
        id: `m${++this.msgSeq}`,
        from: senderId,
        to: targetId,
        kind: 'op',
        createdAtTick: this.tickCount,
        deliverAfterTick: this.tickCount + jitter,
        vectorClock: sender.clock.toJSON(),
        hlc: op.hlc,
        op,
        status: blocked ? 'blocked' : 'in-flight',
        summary: summarizeOp(op),
      };

      if (!blocked && this.rng.chance(this.faults.dropRate)) {
        const dropped: SyncMessage = { ...msg, status: 'dropped' };
        this.messages.push(dropped);
        this.pushTrace({
          type: 'drop',
          from: senderId,
          to: targetId,
          messageId: dropped.id,
          detail: `Dropped packet ${dropped.id}: ${dropped.summary}`,
        });
        continue;
      }

      this.messages.push(msg);

      if (!blocked && this.faults.duplicateRate > 0 && this.rng.chance(this.faults.duplicateRate)) {
        const dup: SyncMessage = {
          ...msg,
          id: `m${++this.msgSeq}`,
          deliverAfterTick: msg.deliverAfterTick + this.rng.int(1, 3),
          duplicated: true,
        };
        this.messages.push(dup);
        this.pushTrace({
          type: 'duplicate',
          from: senderId,
          to: targetId,
          messageId: dup.id,
          detail: `Duplicated packet ${msg.id} → ${dup.id}`,
        });
      }
    }

    if (this.faults.autoDeliver) {
      this.deliverAllReachable();
    }
  }

  /** Deliver a single message by ID. Returns true if applied. */
  deliverMessage(messageId: string): boolean {
    const idx = this.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return false;
    const msg = this.messages[idx] as SyncMessage;
    if (msg.status === 'delivered' || msg.status === 'dropped') return false;

    const sender = this.getReplica(msg.from);
    const target = this.getReplica(msg.to);
    if (!sender.info.online || !target.info.online || this.isLinkBlocked(msg.from, msg.to)) {
      this.messages[idx] = { ...msg, status: 'blocked' };
      return false;
    }

    this.stepClock(1);
    target.hlc.receive(msg.hlc);
    target.clock.merge(msg.vectorClock);

    if (msg.kind === 'op' && msg.op) {
      this.applyOpToReplica(target, msg.op);
    } else if (msg.kind === 'state-sync' && msg.statePayload) {
      this.mergePayloadIntoReplica(target, msg.statePayload);
    }

    this.messages[idx] = { ...msg, status: 'delivered' };
    this.pushTrace({
      type: 'deliver',
      from: msg.from,
      to: msg.to,
      messageId: msg.id,
      detail: `Delivered ${msg.id}: ${msg.summary}`,
      hlc: msg.hlc,
    });
    return true;
  }

  dropMessage(messageId: string): boolean {
    const idx = this.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return false;
    const msg = this.messages[idx] as SyncMessage;
    if (msg.status === 'delivered' || msg.status === 'dropped') return false;
    this.messages[idx] = { ...msg, status: 'dropped' };
    this.pushTrace({
      type: 'drop',
      from: msg.from,
      to: msg.to,
      messageId: msg.id,
      detail: `Manually dropped ${msg.id}: ${msg.summary}`,
    });
    return true;
  }

  duplicateMessage(messageId: string): SyncMessage | null {
    const msg = this.messages.find((m) => m.id === messageId);
    if (!msg || !msg.op) return null;
    const dup: SyncMessage = {
      ...msg,
      id: `m${++this.msgSeq}`,
      status: 'in-flight',
      duplicated: true,
      deliverAfterTick: this.tickCount,
    };
    this.messages.push(dup);
    this.pushTrace({
      type: 'duplicate',
      from: dup.from,
      to: dup.to,
      messageId: dup.id,
      detail: `Duplicated ${msg.id} → ${dup.id}`,
    });
    return dup;
  }

  /** Randomly shuffle order of pending in-flight messages. */
  shuffleInFlight(): number {
    const pendingIndices: number[] = [];
    const pendingMsgs: SyncMessage[] = [];
    for (let i = 0; i < this.messages.length; i++) {
      const m = this.messages[i] as SyncMessage;
      if (m.status === 'in-flight') {
        pendingIndices.push(i);
        pendingMsgs.push(m);
      }
    }
    const shuffled = this.rng.shuffle(pendingMsgs);
    for (let i = 0; i < pendingIndices.length; i++) {
      this.messages[pendingIndices[i] as number] = shuffled[i] as SyncMessage;
    }
    return pendingIndices.length;
  }

  /** Deliver every pending/blocked message whose link is currently healthy. */
  deliverAllReachable(): number {
    let delivered = 0;
    const ids = this.messages
      .filter((m) => m.status === 'in-flight' || m.status === 'blocked')
      .sort((a, b) => a.deliverAfterTick - b.deliverAfterTick)
      .map((m) => m.id);

    for (const id of ids) {
      if (this.deliverMessage(id)) delivered += 1;
    }
    return delivered;
  }

  /** Trigger full-state anti-entropy gossip between all reachable pairs. */
  antiEntropySync(): number {
    let synced = 0;
    for (const fromId of this.replicaOrder) {
      const from = this.getReplica(fromId);
      if (!from.info.online) continue;
      for (const toId of this.replicaOrder) {
        if (fromId === toId) continue;
        const to = this.getReplica(toId);
        if (!to.info.online || this.isLinkBlocked(fromId, toId)) continue;

        const payload = this.serializeReplicaState(from);
        this.mergePayloadIntoReplica(to, payload);
        to.clock.merge(from.clock);
        to.hlc.receive(from.hlc.current());
        synced += 1;
      }
    }
    if (synced > 0) {
      this.stepClock(1);
      this.pushTrace({
        type: 'state-sync',
        from: 'CLUSTER',
        detail: `Anti-entropy state sync completed across ${synced} directed links`,
      });
    }
    return synced;
  }

  /** Heal everything, flush all pending packets, and run anti-entropy gossip. */
  healAndConverge(): void {
    this.healAll();
    this.deliverAllReachable();
    this.antiEntropySync();
  }

  private applyOpToReplica(replica: ReplicaNode, op: CrdtOp): void {
    switch (replica.store.kind) {
      case 'rga':
        if (op.kind === 'rga-insert' || op.kind === 'rga-delete') {
          replica.store.impl.applyOp(op);
        }
        break;
      case 'lww-map':
        if (op.kind === 'map-set' || op.kind === 'map-delete') {
          replica.store.impl.applyOp(op);
        }
        break;
      case 'or-set':
        if (op.kind === 'set-add' || op.kind === 'set-remove') {
          replica.store.impl.applyOp(op);
        }
        break;
      case 'pn-counter':
        if (op.kind === 'counter-delta') {
          replica.store.impl.applyOp(op);
        }
        break;
    }
  }

  private serializeReplicaState(replica: ReplicaNode): SerializedCrdtState {
    return {
      kind: replica.store.kind,
      data: replica.store.impl.getState(),
    };
  }

  private mergePayloadIntoReplica(replica: ReplicaNode, payload: SerializedCrdtState): void {
    switch (replica.store.kind) {
      case 'rga':
        replica.store.impl.mergeState(payload.data as RgaState);
        break;
      case 'lww-map':
        replica.store.impl.mergeState(payload.data as LwwMapState);
        break;
      case 'or-set':
        replica.store.impl.mergeState(payload.data as OrSetState);
        break;
      case 'pn-counter':
        replica.store.impl.mergeState(payload.data as PnCounterState);
        break;
    }
  }

  private pushTrace(event: Omit<TraceEvent, 'seq' | 'tick'>): void {
    this.trace.push({
      seq: ++this.traceSeq,
      tick: this.tickCount,
      ...event,
    });
    if (this.trace.length > 300) {
      this.trace.splice(0, this.trace.length - 300);
    }
  }

  // --- Convergence & Diagnostics ---

  getConvergenceReport(): ConvergenceReport {
    const hashByReplica: Record<ReplicaId, string> = {};
    const metricsByReplica: Record<ReplicaId, CrdtMetrics> = {};
    const onlineHashes = new Set<string>();
    const allHashes = new Set<string>();
    let totalTombstones = 0;
    let totalLiveEntries = 0;
    let minClock = Infinity;
    let maxClock = 0;

    for (const id of this.replicaOrder) {
      const node = this.getReplica(id);
      const hash = node.store.impl.canonicalHash();
      const metrics = node.store.impl.metrics();
      hashByReplica[id] = hash;
      metricsByReplica[id] = metrics;
      allHashes.add(hash);
      if (node.info.online) onlineHashes.add(hash);
      totalTombstones += metrics.tombstones;
      totalLiveEntries += metrics.liveEntries;

      const cSum = node.clock.sum();
      if (cSum < minClock) minClock = cSum;
      if (cSum > maxClock) maxClock = cSum;
    }

    const divergentPairs: Array<[ReplicaId, ReplicaId]> = [];
    for (let i = 0; i < this.replicaOrder.length; i++) {
      for (let j = i + 1; j < this.replicaOrder.length; j++) {
        const a = this.replicaOrder[i] as ReplicaId;
        const b = this.replicaOrder[j] as ReplicaId;
        if (hashByReplica[a] !== hashByReplica[b]) {
          divergentPairs.push([a, b]);
        }
      }
    }

    return {
      converged: allHashes.size <= 1,
      onlineConverged: onlineHashes.size <= 1,
      hashByReplica,
      uniqueHashes: allHashes.size,
      divergentPairs,
      metricsByReplica,
      totalTombstones,
      totalLiveEntries,
      maxClockDrift: minClock === Infinity ? 0 : maxClock - minClock,
    };
  }

  snapshot(): ClusterSnapshot {
    const convergence = this.getConvergenceReport();
    const replicas = this.replicaOrder.map((id) => {
      const node = this.getReplica(id);
      const base = {
        info: { ...node.info },
        vectorClock: node.clock.toJSON(),
        hlc: node.hlc.current(),
        hash: convergence.hashByReplica[id] ?? '',
        metrics: convergence.metricsByReplica[id] ?? node.store.impl.metrics(),
      };
      switch (node.store.kind) {
        case 'rga':
          return { ...base, text: node.store.impl.text(), rgaNodes: node.store.impl.allNodes() };
        case 'lww-map':
          return { ...base, mapEntries: node.store.impl.detailedEntries() };
        case 'or-set':
          return { ...base, setEntries: node.store.impl.entriesWithDots() };
        case 'pn-counter':
          return { ...base, counter: node.store.impl.snapshot() };
      }
    });

    return {
      tick: this.tickCount,
      kind: this.kind,
      replicas,
      messages: this.messages.slice(-150).map((m) => ({ ...m })),
      blockedEdges: Array.from(this.blockedEdges).sort(),
      trace: this.trace.slice(-150),
      dag: this.dagNodes.slice(-80),
      convergence,
      faults: { ...this.faults },
    };
  }
}
