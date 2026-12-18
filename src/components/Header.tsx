import {
  Activity,
  Download,
  FlaskConical,
  GitMerge,
  Network,
  Play,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { CrdtKind } from '../core/types';
import { SCENARIOS } from '../core/scenarios';

interface HeaderProps {
  kind: CrdtKind;
  activeScenarioId: string | null;
  converged: boolean;
  uniqueHashes: number;
  inFlightCount: number;
  blockedCount: number;
  onSelectKind: (kind: CrdtKind) => void;
  onSelectScenario: (id: string) => void;
  onDeliverAll: () => void;
  onAntiEntropy: () => void;
  onHealAndConverge: () => void;
  onOpenFuzzer: () => void;
  onOpenExport: () => void;
}

const CRDT_TABS: Array<{ id: CrdtKind; label: string; hint: string }> = [
  { id: 'rga', label: 'RGA Text', hint: 'Sequence CRDT' },
  { id: 'lww-map', label: 'LWW-Map', hint: 'HLC Key-Value' },
  { id: 'or-set', label: 'OR-Set', hint: 'Add-Wins Set' },
  { id: 'pn-counter', label: 'PN-Counter', hint: 'State Counter' },
];

export function Header({
  kind,
  activeScenarioId,
  converged,
  uniqueHashes,
  inFlightCount,
  blockedCount,
  onSelectKind,
  onSelectScenario,
  onDeliverAll,
  onAntiEntropy,
  onHealAndConverge,
  onOpenFuzzer,
  onOpenExport,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b0e16]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand + Status */}
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20">
            <Network className="h-4.5 w-4.5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-white">SyncLoom</h1>
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-300">
                v1.0
              </span>
            </div>
            <p className="text-[11px] text-slate-400">CRDT &amp; Local-First Sync Studio</p>
          </div>

          <div className="ml-2 hidden h-6 w-px bg-slate-800 sm:block" />

          {/* Live SEC status pill */}
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:flex ${
              converged
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {converged ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Converged (SEC)</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Diverged ({uniqueHashes} states)</span>
              </>
            )}
          </div>
        </div>

        {/* CRDT Mode Tabs */}
        <div className="flex items-center gap-1 rounded-lg border border-slate-800/80 bg-slate-900/70 p-0.5">
          {CRDT_TABS.map((tab) => {
            const active = tab.id === kind;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectKind(tab.id)}
                title={tab.hint}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scenario + Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Sparkles className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-indigo-400" />
            <select
              value={activeScenarioId ?? ''}
              onChange={(e) => {
                if (e.target.value) onSelectScenario(e.target.value);
              }}
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 py-1.5 pl-8 pr-7 text-xs font-medium text-slate-200 outline-none transition hover:border-indigo-500/50 focus:border-indigo-500"
            >
              <option value="">Load Scenario...</option>
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.badge}] {s.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={onDeliverAll}
            disabled={inFlightCount === 0}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:text-sky-200 disabled:cursor-not-allowed disabled:opacity-40"
            title="Deliver all reachable in-flight messages"
          >
            <Play className="h-3.5 w-3.5 text-sky-400" />
            <span>Deliver</span>
            {inFlightCount > 0 && (
              <span className="rounded bg-sky-500/20 px-1.5 py-0.2 font-mono text-[10px] text-sky-300">
                {inFlightCount}
              </span>
            )}
          </button>

          <button
            onClick={onAntiEntropy}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-violet-500/50 hover:text-violet-200"
            title="Run full-state anti-entropy gossip across reachable links"
          >
            <RefreshCw className="h-3.5 w-3.5 text-violet-400" />
            <span className="hidden md:inline">Gossip</span>
          </button>

          <button
            onClick={onHealAndConverge}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-md shadow-indigo-500/20 transition hover:bg-indigo-500"
            title="Heal all partitions, flush queues, and converge"
          >
            <GitMerge className="h-3.5 w-3.5" />
            <span>Heal &amp; Merge</span>
            {blockedCount > 0 && (
              <span className="rounded bg-white/20 px-1 font-mono text-[10px]">{blockedCount}</span>
            )}
          </button>

          <button
            onClick={onOpenFuzzer}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
            title="Run seeded property-based chaos fuzzer"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Chaos Fuzz</span>
          </button>

          <button
            onClick={onOpenExport}
            className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 p-1.5 text-slate-300 transition hover:border-slate-500 hover:text-white"
            title="Export Mermaid sequence diagram or JSON trace"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle telemetry ribbon on mobile */}
      <div className="flex items-center justify-between border-t border-slate-800/60 bg-slate-950/60 px-4 py-1 text-[10px] text-slate-400 sm:hidden">
        <span className="flex items-center gap-1">
          <Activity className="h-3 w-3 text-indigo-400" />
          {converged ? 'Converged' : `Diverged (${uniqueHashes})`}
        </span>
        <span className="font-mono">
          {inFlightCount} in-flight · {blockedCount} blocked
        </span>
      </div>
    </header>
  );
}
