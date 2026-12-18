# SyncLoom Architecture

This document explains the distributed systems primitives, invariants, and layered design inside **SyncLoom**.

## 1. Layered Design

SyncLoom enforces a strict separation between the **pure simulation engine** (`src/core/`), the **headless CLI** (`src/cli/`), and the **interactive React studio** (`src/components/`).

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Presentation Layer                           │
│   React 19 Studio (src/components/)    │   CLI Verifier (src/cli/)   │
├────────────────────────────────────────┴─────────────────────────────┤
│                     Orchestration & Diagnostics                      │
│   SyncCluster  ·  Scenario Registry  ·  Chaos Fuzzer  ·  Exporters   │
├──────────────────────────────────────────────────────────────────────┤
│                    CRDT & Logical Clock Primitives                   │
│   RgaSequence  ·  LwwMap  ·  OrSet  ·  PnCounter  ·  GCounter        │
│   VectorClock  ·  HybridLogicalClock  ·  SeededRng  ·  FNV-1a Hash   │
└──────────────────────────────────────────────────────────────────────┘
```

- `src/core/` has **zero DOM or React dependencies** and runs identically in browsers and Node.js.
- All randomness flows through `SeededRng` (Mulberry32), guaranteeing 100% reproducible fault schedules and fuzzing seeds.

---

## 2. Logical Time Primitives (`src/core/clock.ts`)

### Vector Clocks
A `VectorClock` maps each `ReplicaId` to a monotonically increasing integer counter:
- **Local event**: `VC[i] ← VC[i] + 1`
- **Merge on receive**: `VC[k] ← max(VC[k], remote[k])` for all `k`
- **Partial order**: returns `'before' | 'after' | 'equal' | 'concurrent'`

### Hybrid Logical Clocks (HLC)
Following Kulkarni et al. (2014), each HLC timestamp is a triple `(wall, logical, node)`:
- Guarantees **strict monotonicity** even when physical wall clocks stall or skew.
- Establishes a **total order** across all concurrent events via deterministic lexicographical tie-breaking on `replicaId`.

---

## 3. CRDT Data Structures (`src/core/crdt/`)

Every CRDT exposes a uniform verification surface:
- `applyOp(op): boolean` — idempotent operation application (returns `false` if already seen)
- `mergeState(remote): void` — join-semilattice state merge
- `canonicalHash(): string` — deterministic FNV-1a 32-bit digest of the replica state
- `metrics(): CrdtMetrics` — live entries, tombstones, tombstone ratio, op count, and approximate byte footprint

### RGA Sequence CRDT (`rga.ts`)
- Represents collaborative text as a **causal tree** where each node points to its `originLeft` parent (`null` for `ROOT`).
- Siblings sharing the same `originLeft` are sorted strictly by `(lamportClock DESC, replicaId DESC)`.
- The linearized text is produced by a **pre-order DFS traversal** of the deterministically sorted causal tree.
- Because DFS over a canonically sorted tree is a pure function of the node set, every replica converges to the exact same character order under arbitrary reordering, duplication, and network partitions.
- Out-of-order inserts wait in `pendingInserts` until their `originLeft` arrives; out-of-order deletes wait in `pendingDeletes` until their target node arrives.

### LWW-Element-Map (`lwwmap.ts`)
- Key-value register map with tombstones (`deleted: true`).
- Writes and deletes compete solely on `compareHlc(incoming.hlc, existing.hlc) > 0`, ensuring deterministic total-order winner selection.

### OR-Set (`orset.ts`)
- Observed-Remove Set with **Add-Wins** semantics.
- Each `add(x)` mints a unique dot `replicaId:counter`.
- Each `remove(x)` records only the currently observed dot IDs for `x`.
- Element `x` is present iff it has at least one dot not present in the tombstone dot set.

### G-Counter & PN-Counter (`gcounter.ts`, `pncounter.ts`)
- State-based join-semilattice under pointwise `max`.
- `PnCounter` pairs positive (`P`) and negative (`N`) `GCounter` instances with idempotent op-ID deduplication.

---

## 4. Fault Simulation & Anti-Entropy (`src/core/cluster.ts`)

`SyncCluster` models:
- **Directed network partitions** (`blockedEdges` as `"A->B"` pairs)
- **Offline / online replica transitions**
- **Packet drop, duplication, and reorder jitter**
- **Manual message bus stepping** (deliver, drop, duplicate, shuffle)
- **Full-state anti-entropy gossip** (`antiEntropySync()`) to repair states after packet loss

### Strong Eventual Consistency (SEC) Verification
`src/core/fuzzer.ts` verifies that across randomized concurrent writes, deletes, partitions, drops, duplicates, and out-of-order deliveries, calling `healAndConverge()` always yields `uniqueHashes === 1` across every replica in the cluster.
