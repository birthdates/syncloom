import { SyncCluster } from './cluster.js';
import { SeededRng } from './prng.js';
import type { CrdtKind } from './types.js';

export interface FuzzOptions {
  kind: CrdtKind;
  replicas: number;
  rounds: number;
  opsPerRound: number;
  seed: number;
  dropRate?: number;
  duplicateRate?: number;
  reorderJitter?: number;
}

export interface FuzzRoundResult {
  round: number;
  seed: number;
  opsExecuted: number;
  converged: boolean;
  uniqueHashes: number;
  tombstones: number;
  liveEntries: number;
  elapsedMs: number;
  hashes: Record<string, string>;
}

export interface FuzzSummary {
  kind: CrdtKind;
  replicas: number;
  rounds: number;
  opsPerRound: number;
  totalOps: number;
  passedRounds: number;
  failedRounds: number;
  avgTombstones: number;
  totalElapsedMs: number;
  allPassed: boolean;
  results: FuzzRoundResult[];
}

const SAMPLE_KEYS = ['theme', 'mode', 'lang', 'region', 'tier', 'owner', 'status'];
const SAMPLE_VALUES = ['dark', 'light', 'en', 'fr', 'fast', 'safe', 'active', 'idle'];
const SAMPLE_ITEMS = ['crdt', 'sync', 'mesh', 'local', 'edge', 'raft', 'hlc', 'dot'];
const SAMPLE_CHARS = 'abcdefghij0123456789 ';

/**
 * Seeded property-based chaos fuzzer.
 * Applies randomized concurrent mutations, network partitions,
 * packet drops, duplicates, and out-of-order deliveries, then heals
 * and asserts Strong Eventual Consistency (SEC): identical canonical
 * hashes across every replica.
 */
export function runFuzzer(opts: FuzzOptions): FuzzSummary {
  const results: FuzzRoundResult[] = [];
  let totalOps = 0;
  let passedRounds = 0;
  let tombstoneSum = 0;
  const overallStart = performance.now();

  for (let r = 0; r < opts.rounds; r++) {
    const roundSeed = (opts.seed + r * 7919) >>> 0;
    const rng = new SeededRng(roundSeed);
    const start = performance.now();

    const cluster = new SyncCluster(opts.kind, opts.replicas, roundSeed, {
      dropRate: opts.dropRate ?? 0.15,
      duplicateRate: opts.duplicateRate ?? 0.2,
      reorderJitter: opts.reorderJitter ?? 4,
      autoDeliver: false,
    });
    const ids = cluster.getReplicaIds();

    for (let i = 0; i < opts.opsPerRound; i++) {
      // Periodically inject partitions or heals
      if (rng.chance(0.08)) {
        const a = rng.pick(ids);
        const b = rng.pick(ids);
        if (a !== b) cluster.toggleLink(a, b, rng.chance(0.7));
      }
      if (rng.chance(0.06)) {
        const target = rng.pick(ids);
        cluster.setReplicaOnline(target, rng.chance(0.6));
      }
      if (rng.chance(0.15)) {
        cluster.shuffleInFlight();
        cluster.deliverAllReachable();
      }

      const actor = rng.pick(ids);
      switch (opts.kind) {
        case 'rga': {
          const textLen = cluster.getReplica(actor).store.kind === 'rga'
            ? (cluster.getReplica(actor).store as { kind: 'rga'; impl: { text(): string } }).impl.text().length
            : 0;
          if (textLen > 0 && rng.chance(0.32)) {
            cluster.deleteChar(actor, rng.int(0, textLen - 1));
          } else {
            const idx = rng.int(0, textLen);
            const ch = SAMPLE_CHARS[rng.int(0, SAMPLE_CHARS.length - 1)] ?? 'x';
            cluster.insertChar(actor, idx, ch);
          }
          break;
        }
        case 'lww-map': {
          const k = rng.pick(SAMPLE_KEYS);
          if (rng.chance(0.28)) {
            cluster.deleteMapKey(actor, k);
          } else {
            cluster.setMapKey(actor, k, rng.pick(SAMPLE_VALUES));
          }
          break;
        }
        case 'or-set': {
          const item = rng.pick(SAMPLE_ITEMS);
          if (rng.chance(0.35)) {
            cluster.removeSetItem(actor, item);
          } else {
            cluster.addSetItem(actor, item);
          }
          break;
        }
        case 'pn-counter': {
          const delta = rng.int(-15, 25);
          cluster.addCounter(actor, delta === 0 ? 1 : delta);
          break;
        }
      }
    }

    // Heal all faults, flush queues, run anti-entropy state gossip
    cluster.healAndConverge();
    const report = cluster.getConvergenceReport();
    const elapsedMs = performance.now() - start;

    totalOps += opts.opsPerRound;
    tombstoneSum += report.totalTombstones / opts.replicas;
    if (report.converged) passedRounds += 1;

    results.push({
      round: r + 1,
      seed: roundSeed,
      opsExecuted: opts.opsPerRound,
      converged: report.converged,
      uniqueHashes: report.uniqueHashes,
      tombstones: Math.round(report.totalTombstones / opts.replicas),
      liveEntries: Math.round(report.totalLiveEntries / opts.replicas),
      elapsedMs,
      hashes: report.hashByReplica,
    });
  }

  const totalElapsedMs = performance.now() - overallStart;
  return {
    kind: opts.kind,
    replicas: opts.replicas,
    rounds: opts.rounds,
    opsPerRound: opts.opsPerRound,
    totalOps,
    passedRounds,
    failedRounds: opts.rounds - passedRounds,
    avgTombstones: opts.rounds === 0 ? 0 : tombstoneSum / opts.rounds,
    totalElapsedMs,
    allPassed: passedRounds === opts.rounds,
    results,
  };
}
