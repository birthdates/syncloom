export type ReplicaId = string;

export type CrdtKind = 'rga' | 'lww-map' | 'or-set' | 'pn-counter';

export type VectorClockMap = Record<ReplicaId, number>;

export interface HlcTimestamp {
  readonly wall: number;
  readonly logical: number;
  readonly node: ReplicaId;
}

export interface Dot {
  readonly replicaId: ReplicaId;
  readonly counter: number;
}

export type PartialOrder = 'before' | 'after' | 'equal' | 'concurrent';

export interface CrdtMetrics {
  readonly liveEntries: number;
  readonly tombstones: number;
  readonly tombstoneRatio: number;
  readonly totalOps: number;
  readonly approxBytes: number;
}

export type RgaOp =
  | {
      readonly kind: 'rga-insert';
      readonly id: string;
      readonly replicaId: ReplicaId;
      readonly clock: number;
      readonly dot: Dot;
      readonly char: string;
      readonly originLeft: string | null;
      readonly originRight: string | null;
      readonly hlc: HlcTimestamp;
    }
  | {
      readonly kind: 'rga-delete';
      readonly id: string;
      readonly replicaId: ReplicaId;
      readonly clock: number;
      readonly dot: Dot;
      readonly targetId: string;
      readonly hlc: HlcTimestamp;
    };

export type LwwMapOp =
  | {
      readonly kind: 'map-set';
      readonly id: string;
      readonly replicaId: ReplicaId;
      readonly dot: Dot;
      readonly key: string;
      readonly value: string;
      readonly hlc: HlcTimestamp;
    }
  | {
      readonly kind: 'map-delete';
      readonly id: string;
      readonly replicaId: ReplicaId;
      readonly dot: Dot;
      readonly key: string;
      readonly hlc: HlcTimestamp;
    };

export type OrSetOp =
  | {
      readonly kind: 'set-add';
      readonly id: string;
      readonly replicaId: ReplicaId;
      readonly dot: Dot;
      readonly value: string;
      readonly hlc: HlcTimestamp;
    }
  | {
      readonly kind: 'set-remove';
      readonly id: string;
      readonly replicaId: ReplicaId;
      readonly dot: Dot;
      readonly value: string;
      readonly observedDots: readonly string[];
      readonly hlc: HlcTimestamp;
    };

export type PnCounterOp = {
  readonly kind: 'counter-delta';
  readonly id: string;
  readonly replicaId: ReplicaId;
  readonly dot: Dot;
  readonly delta: number;
  readonly hlc: HlcTimestamp;
};

export type CrdtOp = RgaOp | LwwMapOp | OrSetOp | PnCounterOp;

export interface SyncMessage {
  readonly id: string;
  readonly from: ReplicaId;
  readonly to: ReplicaId;
  readonly kind: 'op' | 'state-sync';
  readonly createdAtTick: number;
  readonly deliverAfterTick: number;
  readonly vectorClock: VectorClockMap;
  readonly hlc: HlcTimestamp;
  readonly op?: CrdtOp;
  readonly statePayload?: SerializedCrdtState;
  readonly status: 'in-flight' | 'delivered' | 'dropped' | 'blocked';
  readonly duplicated?: boolean;
  readonly summary: string;
}

export interface TraceEvent {
  readonly seq: number;
  readonly tick: number;
  readonly type:
    | 'local-op'
    | 'send'
    | 'deliver'
    | 'drop'
    | 'duplicate'
    | 'partition'
    | 'heal'
    | 'state-sync'
    | 'online'
    | 'offline';
  readonly from: ReplicaId;
  readonly to?: ReplicaId;
  readonly messageId?: string;
  readonly detail: string;
  readonly hlc?: HlcTimestamp;
}

export interface DagNode {
  readonly id: string;
  readonly replicaId: ReplicaId;
  readonly lamport: number;
  readonly dot: Dot;
  readonly parents: readonly string[];
  readonly label: string;
  readonly kind: CrdtOp['kind'];
  readonly hlc: HlcTimestamp;
  readonly vectorClock: VectorClockMap;
  readonly tick: number;
}

export interface SerializedCrdtState {
  readonly kind: CrdtKind;
  readonly data: unknown;
}

export interface FaultConfig {
  dropRate: number;      // 0..1
  duplicateRate: number; // 0..1
  reorderJitter: number; // 0..6 ticks
  autoDeliver: boolean;
}

export interface ReplicaInfo {
  readonly id: ReplicaId;
  readonly name: string;
  readonly color: string;
  readonly region: string;
  online: boolean;
}

export interface ConvergenceReport {
  readonly converged: boolean;
  readonly onlineConverged: boolean;
  readonly hashByReplica: Record<ReplicaId, string>;
  readonly uniqueHashes: number;
  readonly divergentPairs: ReadonlyArray<readonly [ReplicaId, ReplicaId]>;
  readonly metricsByReplica: Record<ReplicaId, CrdtMetrics>;
  readonly totalTombstones: number;
  readonly totalLiveEntries: number;
  readonly maxClockDrift: number;
}
