import { Link2, Link2Off, Scissors, ShieldCheck } from 'lucide-react';
import type { FaultConfig, ReplicaId, ReplicaInfo } from '../core/types';

interface PartitionMatrixProps {
  replicas: ReplicaInfo[];
  blockedEdges: string[];
  faults: FaultConfig;
  onToggleLink: (from: ReplicaId, to: ReplicaId) => void;
  onPartitionAll: () => void;
  onHealAll: () => void;
  onUpdateFaults: (patch: Partial<FaultConfig>) => void;
}

export function PartitionMatrix({
  replicas,
  blockedEdges,
  faults,
  onToggleLink,
  onPartitionAll,
  onHealAll,
  onUpdateFaults,
}: PartitionMatrixProps) {
  const blockedSet = new Set(blockedEdges);

  return (
    <div className="panel-surface flex flex-col gap-3 rounded-xl p-3.5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold text-white">Partition Matrix &amp; Faults</h3>
          <p className="text-[10px] text-slate-400">Click any peer link to toggle a split</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onPartitionAll}
            className="flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Scissors className="h-3 w-3" />
            Split All
          </button>
          <button
            onClick={onHealAll}
            className="flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20"
          >
            <ShieldCheck className="h-3 w-3" />
            Heal
          </button>
        </div>
      </div>

      {/* NxN Connectivity Grid */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-center font-mono text-[11px]">
          <thead>
            <tr>
              <th className="w-8" />
              {replicas.map((r) => (
                <th key={r.id} className="pb-0.5 text-[10px] font-semibold" style={{ color: r.color }}>
                  {r.id}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {replicas.map((row) => (
              <tr key={row.id}>
                <td className="text-[10px] font-semibold" style={{ color: row.color }}>
                  {row.id}
                </td>
                {replicas.map((col) => {
                  if (row.id === col.id) {
                    return (
                      <td
                        key={col.id}
                        className="h-8 rounded-md bg-slate-900/50 text-[10px] text-slate-600"
                      >
                        —
                      </td>
                    );
                  }
                  const blocked = blockedSet.has(`${row.id}->${col.id}`);
                  return (
                    <td key={col.id}>
                      <button
                        onClick={() => onToggleLink(row.id, col.id)}
                        className={`flex h-8 w-full items-center justify-center rounded-md border transition ${
                          blocked
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                            : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                        }`}
                        title={blocked ? `Heal ${row.id} ↔ ${col.id}` : `Partition ${row.id} ↔ ${col.id}`}
                      >
                        {blocked ? (
                          <Link2Off className="h-3.5 w-3.5" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Fault Injection Sliders */}
      <div className="space-y-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
        <label className="block">
          <div className="mb-0.5 flex justify-between text-slate-400">
            <span>Packet Drop Rate</span>
            <span className="font-mono text-rose-300">{Math.round(faults.dropRate * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.8}
            step={0.05}
            value={faults.dropRate}
            onChange={(e) => onUpdateFaults({ dropRate: Number(e.target.value) })}
            className="w-full accent-rose-500"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-slate-400">
            <span>Duplicate Rate</span>
            <span className="font-mono text-violet-300">
              {Math.round(faults.duplicateRate * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.8}
            step={0.05}
            value={faults.duplicateRate}
            onChange={(e) => onUpdateFaults({ duplicateRate: Number(e.target.value) })}
            className="w-full accent-violet-500"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-slate-400">
            <span>Reorder Jitter</span>
            <span className="font-mono text-amber-300">{faults.reorderJitter} ticks</span>
          </div>
          <input
            type="range"
            min={0}
            max={6}
            step={1}
            value={faults.reorderJitter}
            onChange={(e) => onUpdateFaults({ reorderJitter: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5">
          <span className="text-slate-300">Auto-deliver healthy links</span>
          <input
            type="checkbox"
            checked={faults.autoDeliver}
            onChange={(e) => onUpdateFaults({ autoDeliver: e.target.checked })}
            className="h-3.5 w-3.5 accent-indigo-500"
          />
        </label>
      </div>
    </div>
  );
}
