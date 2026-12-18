#!/usr/bin/env node
import { SCENARIOS } from '../core/scenarios.js';
import { runFuzzer } from '../core/fuzzer.js';
import { SyncCluster } from '../core/cluster.js';
import type { CrdtKind } from '../core/types.js';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';
const MAGENTA = '\x1b[35m';

function printBanner(): void {
  console.log(`${BOLD}${CYAN}
  ╔══════════════════════════════════════════════════════════╗
  ║   SyncLoom v1.0.0 — CRDT Convergence & Chaos Verifier    ║
  ╚══════════════════════════════════════════════════════════╝${RESET}`);
}

function parseFlag(args: string[], name: string, fallback: string): string {
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1] as string;
  }
  return fallback;
}

function cmdVerify(): number {
  printBanner();
  console.log(`\n${BOLD}Verifying ${SCENARIOS.length} built-in fault scenarios...${RESET}\n`);
  console.log(
    `${DIM}  ${'SCENARIO'.padEnd(32)} ${'CRDT'.padEnd(11)} ${'PRE-HEAL'.padEnd(12)} ${'POST-HEAL'.padEnd(12)} HASH${RESET}`
  );
  console.log(`${DIM}  ${'─'.repeat(78)}${RESET}`);

  let failed = 0;
  for (const s of SCENARIOS) {
    const cluster = s.setup();
    const pre = cluster.getConvergenceReport();
    cluster.healAndConverge();
    const post = cluster.getConvergenceReport();
    const firstHash = Object.values(post.hashByReplica)[0] ?? '--------';

    const preLabel = pre.converged
      ? `${GREEN}converged${RESET}   `
      : `${YELLOW}divergent(${pre.uniqueHashes})${RESET}`;
    const postLabel = post.converged
      ? `${GREEN}PASS${RESET}        `
      : `${RED}FAIL${RESET}        `;

    if (!post.converged) failed += 1;

    console.log(
      `  ${s.name.padEnd(32)} ${MAGENTA}${s.badge.padEnd(11)}${RESET} ${preLabel} ${postLabel} ${DIM}#${firstHash}${RESET}`
    );
  }

  console.log(`\n  ${failed === 0 ? `${GREEN}${BOLD}✓ All ${SCENARIOS.length} scenarios converged to identical canonical hashes.${RESET}` : `${RED}${BOLD}✗ ${failed} scenario(s) failed to converge.${RESET}`}\n`);
  return failed === 0 ? 0 : 1;
}

function cmdFuzz(args: string[]): number {
  printBanner();
  const kindArg = parseFlag(args, 'kind', 'all');
  const rounds = Number.parseInt(parseFlag(args, 'rounds', '20'), 10);
  const opsPerRound = Number.parseInt(parseFlag(args, 'ops', '120'), 10);
  const replicas = Number.parseInt(parseFlag(args, 'replicas', '4'), 10);
  const seed = Number.parseInt(parseFlag(args, 'seed', '2026'), 10);

  const kinds: CrdtKind[] =
    kindArg === 'all'
      ? ['rga', 'lww-map', 'or-set', 'pn-counter']
      : [kindArg as CrdtKind];

  console.log(
    `\n${BOLD}Running chaos fuzzer${RESET} ${DIM}(rounds=${rounds}, ops=${opsPerRound}, replicas=${replicas}, seed=${seed}, drop=15%, dup=20%, jitter=4)${RESET}\n`
  );
  console.log(
    `${DIM}  ${'CRDT'.padEnd(12)} ${'ROUNDS'.padEnd(10)} ${'TOTAL OPS'.padEnd(12)} ${'AVG TOMB'.padEnd(10)} ${'TIME'.padEnd(10)} STATUS${RESET}`
  );
  console.log(`${DIM}  ${'─'.repeat(68)}${RESET}`);

  let failed = 0;
  for (const kind of kinds) {
    const summary = runFuzzer({
      kind,
      replicas,
      rounds,
      opsPerRound,
      seed,
      dropRate: 0.15,
      duplicateRate: 0.2,
      reorderJitter: 4,
    });
    if (!summary.allPassed) failed += summary.failedRounds;
    const status = summary.allPassed
      ? `${GREEN}${BOLD}✓ SEC VERIFIED${RESET}`
      : `${RED}${BOLD}✗ ${summary.failedRounds} DIVERGED${RESET}`;
    console.log(
      `  ${MAGENTA}${kind.padEnd(12)}${RESET} ${(summary.passedRounds + '/' + summary.rounds).padEnd(10)} ${String(summary.totalOps).padEnd(12)} ${summary.avgTombstones.toFixed(1).padEnd(10)} ${(summary.totalElapsedMs.toFixed(1) + 'ms').padEnd(10)} ${status}`
    );
  }

  console.log('');
  return failed === 0 ? 0 : 1;
}

function cmdBench(): number {
  printBanner();
  console.log(`\n${BOLD}Benchmarking CRDT mutation + gossip sync throughput (1,000 ops / CRDT)...${RESET}\n`);
  console.log(
    `${DIM}  ${'CRDT'.padEnd(12)} ${'OPS'.padEnd(8)} ${'TIME'.padEnd(10)} ${'THROUGHPUT'.padEnd(16)} ${'TOMBSTONES'.padEnd(12)} BYTES/REPLICA${RESET}`
  );
  console.log(`${DIM}  ${'─'.repeat(76)}${RESET}`);

  const kinds: CrdtKind[] = ['rga', 'lww-map', 'or-set', 'pn-counter'];
  const ops = 1000;

  for (const kind of kinds) {
    const cluster = new SyncCluster(kind, 3, 999);
    const ids = cluster.getReplicaIds();
    const start = performance.now();

    for (let i = 0; i < ops; i++) {
      const actor = ids[i % ids.length] as string;
      switch (kind) {
        case 'rga':
          if (i % 5 === 4) cluster.deleteChar(actor, 0);
          else cluster.insertChar(actor, 0, String.fromCharCode(97 + (i % 26)));
          break;
        case 'lww-map':
          if (i % 4 === 3) cluster.deleteMapKey(actor, `k${i % 40}`);
          else cluster.setMapKey(actor, `k${i % 40}`, `v${i}`);
          break;
        case 'or-set':
          if (i % 3 === 2) cluster.removeSetItem(actor, `item-${i % 30}`);
          else cluster.addSetItem(actor, `item-${i % 30}`);
          break;
        case 'pn-counter':
          cluster.addCounter(actor, i % 2 === 0 ? 3 : -1);
          break;
      }
      if (i % 50 === 0) cluster.deliverAllReachable();
    }
    cluster.healAndConverge();
    const elapsed = performance.now() - start;
    const opsPerSec = Math.round((ops / elapsed) * 1000);
    const report = cluster.getConvergenceReport();
    const avgBytes = Math.round(
      Object.values(report.metricsByReplica).reduce((s, m) => s + m.approxBytes, 0) / ids.length
    );

    console.log(
      `  ${MAGENTA}${kind.padEnd(12)}${RESET} ${String(ops).padEnd(8)} ${(elapsed.toFixed(1) + 'ms').padEnd(10)} ${GREEN}${(opsPerSec.toLocaleString() + ' ops/s').padEnd(16)}${RESET} ${String(Math.round(report.totalTombstones / ids.length)).padEnd(12)} ${avgBytes.toLocaleString()} B`
    );
  }
  console.log('');
  return 0;
}

function cmdHelp(): number {
  printBanner();
  console.log(`
${BOLD}Usage:${RESET}
  syncloom verify                    Verify all built-in fault scenarios
  syncloom fuzz [options]            Run seeded property-based chaos fuzzer
  syncloom bench                     Benchmark mutation & sync throughput

${BOLD}Fuzz Options:${RESET}
  --kind <rga|lww-map|or-set|pn-counter|all>   Target CRDT (default: all)
  --rounds <n>                                 Rounds per CRDT (default: 20)
  --ops <n>                                    Ops per round (default: 120)
  --replicas <n>                               Replica count (default: 4)
  --seed <n>                                   Deterministic seed (default: 2026)
`);
  return 0;
}

const [, , command = 'verify', ...rest] = process.argv;

let exitCode = 0;
switch (command) {
  case 'verify':
    exitCode = cmdVerify();
    break;
  case 'fuzz':
    exitCode = cmdFuzz(rest);
    break;
  case 'bench':
    exitCode = cmdBench();
    break;
  case 'help':
  case '--help':
  case '-h':
    exitCode = cmdHelp();
    break;
  default:
    console.error(`${RED}Unknown command: ${command}${RESET}`);
    exitCode = cmdHelp();
    break;
}
process.exit(exitCode);
