import { useMemo, useState } from 'react';
import { formatHlc } from '../core/clock';
import type { DagNode, ReplicaInfo } from '../core/types';

interface CausalDagViewProps {
  nodes: DagNode[];
  replicas: ReplicaInfo[];
}

const LANE_HEIGHT = 44;
const COL_WIDTH = 56;
const PAD_LEFT = 56;
const PAD_TOP = 26;

export function CausalDagView({ nodes, replicas }: CausalDagViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const replicaIndex = useMemo(() => {
    const map = new Map<string, number>();
    replicas.forEach((r, i) => map.set(r.id, i));
    return map;
  }, [replicas]);

  const replicaColor = useMemo(() => {
    const map = new Map<string, string>();
    replicas.forEach((r) => map.set(r.id, r.color));
    return map;
  }, [replicas]);

  const visibleNodes = nodes.slice(-24);

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    visibleNodes.forEach((n, idx) => {
      const lane = replicaIndex.get(n.replicaId) ?? 0;
      map.set(n.id, {
        x: PAD_LEFT + idx * COL_WIDTH + 20,
        y: PAD_TOP + lane * LANE_HEIGHT + 16,
      });
    });
    return map;
  }, [visibleNodes, replicaIndex]);

  const width = Math.max(460, PAD_LEFT + visibleNodes.length * COL_WIDTH + 40);
  const height = PAD_TOP + Math.max(1, replicas.length) * LANE_HEIGHT + 18;
  const selected = visibleNodes.find((n) => n.id === selectedId) ?? visibleNodes[visibleNodes.length - 1] ?? null;

  return (
    <div className="panel-surface flex flex-col overflow-hidden rounded-xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2.5">
        <div>
          <h3 className="text-xs font-semibold text-white">Causal History DAG</h3>
          <p className="text-[10px] text-slate-400">
            Swimlane timeline of local operations &amp; causal lineage ({visibleNodes.length} shown)
          </p>
        </div>
        {selected && (
          <div className="hidden rounded-md border border-slate-800 bg-slate-950/90 px-2 py-1 font-mono text-[10px] text-slate-300 md:block">
            <span className="text-indigo-300">{selected.id}</span> · {selected.label} ·{' '}
            <span className="text-slate-500">{formatHlc(selected.hlc)}</span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto bg-slate-950/50 p-2">
        {visibleNodes.length === 0 ? (
          <div className="flex h-36 items-center justify-center text-xs text-slate-500">
            Operations will appear here as replicas mutate state.
          </div>
        ) : (
          <svg width={width} height={height} className="block select-none">
            {/* Swimlane lines & labels */}
            {replicas.map((r, i) => {
              const y = PAD_TOP + i * LANE_HEIGHT + 16;
              return (
                <g key={r.id}>
                  <line
                    x1={PAD_LEFT - 10}
                    y1={y}
                    x2={width - 12}
                    y2={y}
                    stroke="rgba(148,163,184,0.1)"
                    strokeDasharray="3 4"
                  />
                  <text
                    x={12}
                    y={y + 4}
                    fill={r.color}
                    fontSize={11}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={600}
                  >
                    {r.id}
                  </text>
                </g>
              );
            })}

            {/* Parent causal edges */}
            {visibleNodes.map((n) => {
              const to = positions.get(n.id);
              if (!to) return null;
              return n.parents.map((pid) => {
                const from = positions.get(pid);
                if (!from) return null;
                return (
                  <path
                    key={`${pid}-${n.id}`}
                    d={`M ${from.x} ${from.y} L ${to.x} ${to.y}`}
                    stroke={replicaColor.get(n.replicaId) ?? '#6366f1'}
                    strokeOpacity={0.45}
                    strokeWidth={1.75}
                    fill="none"
                  />
                );
              });
            })}

            {/* Operation nodes */}
            {visibleNodes.map((n) => {
              const pos = positions.get(n.id);
              if (!pos) return null;
              const color = replicaColor.get(n.replicaId) ?? '#6366f1';
              const isSelected = selected?.id === n.id;
              return (
                <g
                  key={n.id}
                  onClick={() => setSelectedId(n.id)}
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <circle cx={pos.x} cy={pos.y} r={13} fill={color} fillOpacity={0.18} />
                  )}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={7}
                    fill="#0f172a"
                    stroke={color}
                    strokeWidth={isSelected ? 2.5 : 1.75}
                  />
                  <text
                    x={pos.x}
                    y={pos.y - 12}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {n.label.slice(0, 6)}
                  </text>
                  <text
                    x={pos.x}
                    y={pos.y + 19}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize={8}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    t{n.tick}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
