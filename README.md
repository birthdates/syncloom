# SyncLoom

**Interactive CRDT & Local-First Sync Studio** — visualize, fault-inject, chaos-fuzz, and formally verify Conflict-Free Replicated Data Types in real time.

[![CI](https://github.com/birthdates/syncloom/actions/workflows/ci.yml/badge.svg)](https://github.com/birthdates/syncloom/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Tests: Vitest](https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white)](vitest.config.ts)

![SyncLoom Studio Preview](docs/screenshots/studio-preview.svg)

---

## Why SyncLoom?

Building local-first software is hard because subtle bugs in replication, clock skew, or out-of-order delivery only appear under real network partitions. **SyncLoom** gives distributed systems engineers a hands-on workbench to:

- Edit **3 concurrent replicas side-by-side** across 4 real CRDT families:
  - **RGA Sequence** (collaborative text with causal-tree pre-order linearization & tombstone inspector)
  - **LWW-Element-Map** (key-value store with Hybrid Logical Clock tie-breaking & tombstones)
  - **OR-Set** (Observed-Remove Set with Add-Wins dot semantics)
  - **PN-Counter** (state-based positive/negative counter with op deduplication)
- **Inject real network faults**: toggle directed/symmetric partitions on an interactive `N×N` matrix, drop or duplicate individual packets, simulate offline replicas, and scramble delivery order with jitter.
- **Inspect causal history**: live SVG **Causal History DAG** swimlane timeline, per-replica **Vector Clocks**, **Hybrid Logical Clocks (HLC)**, tombstone overhead, and canonical **FNV-1a state fingerprints**.
- **Verify Strong Eventual Consistency (SEC)**: run the built-in seeded **Chaos Fuzzer** directly in the browser or from the terminal CLI.
- **Export protocol traces**: generate shareable **Mermaid sequence diagrams** and reproducible **JSON trace snapshots**.

---

## CLI Verification & Benchmarks

SyncLoom ships with a standalone zero-DOM Node CLI (`syncloom`) for CI verification and benchmarking:

```text
  ╔══════════════════════════════════════════════════════════╗
  ║   SyncLoom v1.0.0 — CRDT Convergence & Chaos Verifier    ║
  ╚══════════════════════════════════════════════════════════╝

Verifying 6 built-in fault scenarios...

  SCENARIO                         CRDT        PRE-HEAL     POST-HEAL    HASH
  ──────────────────────────────────────────────────────────────────────────────
  Concurrent Text Interleaving     RGA         divergent(3) PASS         #0f043fc0
  OR-Set Add-Wins Race             OR-Set      divergent(3) PASS         #fe929fc8
  LWW-Map HLC Tie-Break            LWW-Map     divergent(3) PASS         #d29e7c11
  Offline Split-Brain Counter      PN-Counter  divergent(3) PASS         #c3411c69
  Out-of-Order Causal Delivery     RGA         divergent(2) PASS         #4454e5ed
  Packet Loss & Anti-Entropy       OR-Set      divergent(3) PASS         #68cc33b1

  ✓ All 6 scenarios converged to identical canonical hashes.

Running chaos fuzzer (rounds=25, ops=120, replicas=4, seed=2026, drop=15%, dup=20%, jitter=4)

  CRDT         ROUNDS     TOTAL OPS    AVG TOMB   TIME       STATUS
  ────────────────────────────────────────────────────────────────────
  rga          25/25      3000         32.0       119.7ms    ✓ SEC VERIFIED
  lww-map      25/25      3000         2.0        69.5ms     ✓ SEC VERIFIED
  or-set       25/25      3000         48.4       75.2ms     ✓ SEC VERIFIED
  pn-counter   25/25      3000         0.0        73.3ms     ✓ SEC VERIFIED

Benchmarking CRDT mutation + gossip sync throughput (1,000 ops / CRDT)...

  CRDT         OPS      TIME       THROUGHPUT       TOMBSTONES   BYTES/REPLICA
  ────────────────────────────────────────────────────────────────────────────
  rga          1000     115.7ms    8,643 ops/s      200          122,005 B
  lww-map      1000     21.2ms     47,199 ops/s     10           3,273 B
  or-set       1000     21.4ms     46,757 ops/s     0            5,377 B
  pn-counter   1000     22.1ms     45,325 ops/s     0            97 B
```

> Full captured output: [docs/terminal-output.txt](docs/terminal-output.txt)

---

## Built-in Interactive Scenarios

| Scenario | CRDT | What It Demonstrates |
| :--- | :--- | :--- |
| **Concurrent Text Interleaving** | RGA | Two partitioned replicas insert different words at the same cursor offset; deterministic causal-tree linearization converges without interleaving anomalies. |
| **OR-Set Add-Wins Race** | OR-Set | Concurrent `remove("draft")` and `add("draft")` resolve cleanly to `"draft"` remaining present via causal dot tracking. |
| **LWW-Map HLC Tie-Break** | LWW-Map | Concurrent updates and deletes on the same keys resolve deterministically with Hybrid Logical Clocks `(wall, logical, node)`. |
| **Offline Split-Brain Counter** | PN-Counter | An offline replica serves increments while online peers process increments and decrements; zero lost updates on reconnect. |
| **Out-of-Order Causal Delivery** | RGA | High reorder jitter scrambles ops in flight; pending causal buffers hold ops until `originLeft` arrives. |
| **Packet Loss & Anti-Entropy** | OR-Set | 35% drop rate & 25% duplication cause dropped deltas; full-state anti-entropy gossip repairs every replica. |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Launch the interactive studio
npm run dev

# 3. Run strict TypeScript typecheck & Vitest test suite
npm run typecheck
npm test

# 4. Build web studio + headless CLI
npm run build

# 5. Run CLI verifier, chaos fuzzer, and benchmarks
npm run verify
npm run fuzz
npm run bench
```

### Custom Fuzz Runs
```bash
npm run cli -- fuzz --kind rga --rounds 50 --ops 200 --replicas 5 --seed 1337
```

---

## Architecture & Repository Layout

See [ARCHITECTURE.md](ARCHITECTURE.md) for the formal CRDT definitions, logical clock proofs, and causal-tree DFS linearization algorithm.

```
syncloom/
├── .github/workflows/ci.yml   # Node 20 & 22 matrix: typecheck, test, build, CLI fuzz
├── src/
│   ├── core/                  # Pure, zero-DOM TypeScript CRDT & network engine
│   │   ├── clock.ts           # VectorClock & HybridLogicalClock (HLC)
│   │   ├── crdt/              # GCounter, PnCounter, OrSet, LwwMap, RgaSequence
│   │   ├── cluster.ts         # Multi-replica simulator, partitions, message bus
│   │   ├── scenarios.ts       # 6 curated distributed systems fault scenarios
│   │   ├── fuzzer.ts          # Seeded property-based SEC chaos fuzzer
│   │   └── export.ts          # Mermaid sequenceDiagram & JSON trace exporters
│   ├── cli/index.ts           # Developer CLI: verify, fuzz, bench
│   └── components/            # Modular React 19 + Tailwind CSS v4 studio UI
├── tests/                     # 8 Vitest suites (unit, lattice laws, chaos fuzz)
└── docs/                      # SVG visual previews & captured CLI output
```

---

## Testing & Continuous Integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request across **Node.js 20 and 22**:
1. `npm run typecheck` — strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`)
2. `npm test` — 8 test suites covering Vector/HLC ordering, G-Counter lattice laws, OR-Set add-wins concurrency, LWW-Map HLC tie-breaking, RGA out-of-order buffering, scenario convergence, exporters, and 60 seeded chaos fuzz rounds
3. `npm run build` — production Vite bundle & compiled Node CLI
4. `npm run verify` & `npm run fuzz` — end-to-end CLI verification

---

## License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](LICENSE) file for the full text.
