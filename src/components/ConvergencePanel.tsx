import { CheckCircle2, AlertTriangle, Activity, Database, Clock } from 'lucide-react';
import type { ConvergenceReport, TraceEvent } from '../core/types';

interface ConvergencePanelProps {
  convergence: ConvergenceReport;
  trace: TraceEvent[];
}

export function ConvergencePanel({ convergence, trace }: ConvergencePanelProps) {
  const entries = Object.entries(convergence.hashByReplica);
  const tombRatio =
    convergence.totalLiveEntries + convergence.totalTombstones === 0
      ? 0
      : convergence.totalTombstones /
        (convergence.totalLiveEntries + convergence.totalTombstones);

  const recentTrace = [...trace].reverse().slice(0, 20);

  return (
    <div className="panel-surface flex flex-col gap-3 rounded-xl p-3.5">
      {/* Status Header */}
      <div
        className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 ${
          convergence.converged
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
        }`}
      >
        {convergence.converged ? (
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
        ) : (
          <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-400" />
        )}
        <div className="min-w-0">
          <div className="text-xs font-semibold">
            {convergence.converged
              ? 'Strong Eventual Consistency Holds'
              : `${convergence.divergentPairs.length} Divergent Replica Pair(s)`}
          </div>
          <div className="text-[10px] opacity-80">
            {convergence.converged
              ? 'All replicas share identical canonical FNV-1a state hashes.'
              : 'Flush in-flight messages or run Heal & Merge to converge.'}
          </div>
        </div>
      </div>

      {/* Stat Tiles */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2">
          <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-slate-500">
            <Database className="h-2.5 w-2.5" />
            Live
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-white">
            {convergence.totalLiveEntries}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2">
          <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-slate-500">
            <Activity className="h-2.5 w-2.5" />
            Tombstones
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-rose-300">
            {Math.round(tombRatio * 100)}%
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2">
          <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-slate-500">
            <Clock className="h-2.5 w-2.5" />
            Drift
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-indigo-300">
            {convergence.maxClockDrift}
          </div>
        </div>
      </div>

      {/* Hash Fingerprint Comparison */}
      <div className="space-y-1">
        <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
          State Fingerprints
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {entries.map(([id, hash]) => (
            <div
              key={id}
              className="flex items-center justify-between rounded-md border border-slate-800/80 bg-slate-950/80 px-2 py-1 font-mono text-[10px]"
            >
              <span className="text-slate-400">{id}</span>
              <span className={convergence.converged ? 'text-emerald-300' : 'text-amber-300'}>
                #{hash}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Event Trace */}
      <div className="space-y-1 border-t border-slate-800/80 pt-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
          Recent Protocol Trace
        </div>
        <div className="max-h-36 space-y-1 overflow-y-auto pr-1 font-mono text-[10px]">
          {recentTrace.length === 0 ? (
            <div className="text-slate-600 italic">No trace events recorded yet.</div>
          ) : (
            recentTrace.map((ev) => (
              <div key={ev.seq} className="flex gap-2 text-slate-400">
                <span className="shrink-0 text-slate-600">t{String(ev.tick).padStart(2, '0')}</span>
                <span
                  className={`shrink-0 uppercase ${
                    ev.type === 'partition' || ev.type === 'drop' || ev.type === 'offline'
                      ? 'text-rose-400'
                      : ev.type === 'heal' || ev.type === 'deliver' || ev.type === 'online'
                        ? 'text-emerald-400'
                        : 'text-indigo-400'
                  }`}
                >
                  {ev.type}
                </span>
                <span className="truncate text-slate-300">{ev.detail}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
