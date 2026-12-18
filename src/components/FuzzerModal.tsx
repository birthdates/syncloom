import { useState } from 'react';
import { CheckCircle2, FlaskConical, Play, X, XCircle } from 'lucide-react';
import { runFuzzer, type FuzzSummary } from '../core/fuzzer';
import type { CrdtKind } from '../core/types';

interface FuzzerModalProps {
  initialKind: CrdtKind;
  onClose: () => void;
}

export function FuzzerModal({ initialKind, onClose }: FuzzerModalProps) {
  const [kind, setKind] = useState<CrdtKind>(initialKind);
  const [rounds, setRounds] = useState(20);
  const [opsPerRound, setOpsPerRound] = useState(120);
  const [replicas, setReplicas] = useState(4);
  const [dropRate, setDropRate] = useState(0.2);
  const [seed, setSeed] = useState(2026);
  const [summary, setSummary] = useState<FuzzSummary | null>(null);

  const handleRun = () => {
    const res = runFuzzer({
      kind,
      replicas,
      rounds,
      opsPerRound,
      seed,
      dropRate,
      duplicateRate: 0.25,
      reorderJitter: 4,
    });
    setSummary(res);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="panel-surface flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Chaos Fuzzer &amp; SEC Verifier</h2>
              <p className="text-[11px] text-slate-400">
                Seeded property-based testing with partitions, drops, duplicates &amp; reordering
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-xs">
              <span className="mb-1 block text-slate-400">CRDT Type</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as CrdtKind)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
              >
                <option value="rga">RGA Text</option>
                <option value="lww-map">LWW-Map</option>
                <option value="or-set">OR-Set</option>
                <option value="pn-counter">PN-Counter</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Rounds</span>
              <input
                type="number"
                min={5}
                max={100}
                value={rounds}
                onChange={(e) => setRounds(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Ops / Round</span>
              <input
                type="number"
                min={20}
                max={500}
                value={opsPerRound}
                onChange={(e) => setOpsPerRound(Math.max(10, Number(e.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Replicas</span>
              <input
                type="number"
                min={2}
                max={5}
                value={replicas}
                onChange={(e) => setReplicas(Math.min(5, Math.max(2, Number(e.target.value))))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Drop Rate ({Math.round(dropRate * 100)}%)</span>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.05}
                value={dropRate}
                onChange={(e) => setDropRate(Number(e.target.value))}
                className="mt-2 w-full accent-rose-500"
              />
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-slate-400">Seed</span>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <button
            onClick={handleRun}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500"
          >
            <Play className="h-3.5 w-3.5" />
            Run {rounds * opsPerRound} Randomized Faulty Operations
          </button>

          {summary && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/90 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {summary.allPassed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-400" />
                  )}
                  <span className="text-sm font-semibold text-white">
                    {summary.allPassed
                      ? `All ${summary.rounds} rounds converged (SEC Verified)`
                      : `${summary.failedRounds} round(s) failed`}
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {summary.totalElapsedMs.toFixed(1)} ms
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs">
                <div className="rounded-lg bg-slate-900 p-2">
                  <div className="text-[9px] text-slate-500">TOTAL OPS</div>
                  <div className="font-semibold text-white">{summary.totalOps}</div>
                </div>
                <div className="rounded-lg bg-slate-900 p-2">
                  <div className="text-[9px] text-slate-500">PASSED</div>
                  <div className="font-semibold text-emerald-400">
                    {summary.passedRounds}/{summary.rounds}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 p-2">
                  <div className="text-[9px] text-slate-500">AVG TOMBS</div>
                  <div className="font-semibold text-rose-300">
                    {summary.avgTombstones.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 p-2">
                  <div className="text-[9px] text-slate-500">OPS/SEC</div>
                  <div className="font-semibold text-indigo-300">
                    {Math.round((summary.totalOps / Math.max(0.1, summary.totalElapsedMs)) * 1000).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Per-round status strip */}
              <div>
                <div className="mb-1 text-[10px] text-slate-500">Per-Round Convergence Results</div>
                <div className="flex flex-wrap gap-1">
                  {summary.results.map((r) => (
                    <span
                      key={r.round}
                      title={`Round #${r.round} (seed=${r.seed}): ${r.opsExecuted} ops, ${r.elapsedMs.toFixed(1)}ms, converged=${r.converged}`}
                      className={`h-4 w-4 rounded-sm ${
                        r.converged ? 'bg-emerald-500/70' : 'bg-rose-500'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
