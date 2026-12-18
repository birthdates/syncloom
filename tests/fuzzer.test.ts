import { describe, expect, it } from 'vitest';
import { runFuzzer } from '../src/core/fuzzer';
import type { CrdtKind } from '../src/core/types';

describe('Chaos Fuzzer (Strong Eventual Consistency)', () => {
  const kinds: CrdtKind[] = ['rga', 'lww-map', 'or-set', 'pn-counter'];

  for (const kind of kinds) {
    it(`maintains SEC for ${kind} across 15 chaotic rounds`, () => {
      const summary = runFuzzer({
        kind,
        replicas: 4,
        rounds: 15,
        opsPerRound: 80,
        seed: 2026,
        dropRate: 0.2,
        duplicateRate: 0.25,
        reorderJitter: 4,
      });

      expect(summary.failedRounds).toBe(0);
      expect(summary.allPassed).toBe(true);
    });
  }
});
