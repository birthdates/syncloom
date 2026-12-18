import { useState } from 'react';
import {
  Clock,
  Delete,
  Eye,
  Minus,
  Plus,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { formatHlc } from '../core/clock';
import type { ClusterSnapshot } from '../core/cluster';
import type { CrdtKind, ReplicaId } from '../core/types';

type ReplicaSnapshot = ClusterSnapshot['replicas'][number];

interface ReplicaCardProps {
  replica: ReplicaSnapshot;
  kind: CrdtKind;
  isConverged: boolean;
  onToggleOnline: (id: ReplicaId, online: boolean) => void;
  onInsertText: (id: ReplicaId, index: number, text: string) => void;
  onDeleteChar: (id: ReplicaId, index: number) => void;
  onSetMapKey: (id: ReplicaId, key: string, value: string) => void;
  onDeleteMapKey: (id: ReplicaId, key: string) => void;
  onAddSetItem: (id: ReplicaId, value: string) => void;
  onRemoveSetItem: (id: ReplicaId, value: string) => void;
  onAddCounter: (id: ReplicaId, delta: number) => void;
}

export function ReplicaCard({
  replica,
  kind,
  isConverged,
  onToggleOnline,
  onInsertText,
  onDeleteChar,
  onSetMapKey,
  onDeleteMapKey,
  onAddSetItem,
  onRemoveSetItem,
  onAddCounter,
}: ReplicaCardProps) {
  const { info, vectorClock, hlc, hash, metrics } = replica;
  const [textInput, setTextInput] = useState('');
  const [showTombstones, setShowTombstones] = useState(false);
  const [mapKey, setMapKey] = useState('');
  const [mapVal, setMapVal] = useState('');
  const [setItem, setSetItem] = useState('');

  const vcLabel = Object.entries(vectorClock)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join(', ');

  return (
    <div
      className={`panel-surface flex flex-col overflow-hidden rounded-xl transition-all ${
        !info.online ? 'opacity-80 ring-1 ring-rose-500/30' : ''
      }`}
    >
      {/* Top Replica Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 rounded-full shadow-sm"
            style={{ backgroundColor: info.color, boxShadow: `0 0 8px ${info.color}80` }}
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-white">{info.name}</span>
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-slate-400">
                {info.region}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
              isConverged
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
            title="Canonical FNV-1a state digest"
          >
            #{hash}
          </span>
          <button
            onClick={() => onToggleOnline(info.id, !info.online)}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
              info.online
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
            }`}
            title={info.online ? 'Simulate replica going offline' : 'Reconnect replica'}
          >
            {info.online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {info.online ? 'Online' : 'Offline'}
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="flex-1 p-3.5">
        {kind === 'rga' && (
          <div className="space-y-2.5">
            <div className="relative rounded-lg border border-slate-700/70 bg-slate-950/90 p-3 font-mono text-sm leading-relaxed text-slate-100">
              {replica.text && replica.text.length > 0 ? (
                <span className="break-all whitespace-pre-wrap">{replica.text}</span>
              ) : (
                <span className="text-slate-600 italic">Empty document...</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && textInput.length > 0) {
                    onInsertText(info.id, replica.text?.length ?? 0, textInput);
                    setTextInput('');
                  }
                }}
                placeholder="Type text to append..."
                className="flex-1 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              <button
                onClick={() => {
                  if (textInput.length > 0) {
                    onInsertText(info.id, replica.text?.length ?? 0, textInput);
                    setTextInput('');
                  }
                }}
                className="rounded-lg bg-indigo-600/90 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
                title="Append at end"
              >
                End
              </button>
              <button
                onClick={() => {
                  if (textInput.length > 0) {
                    onInsertText(info.id, 0, textInput);
                    setTextInput('');
                  }
                }}
                className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                title="Prepend at start"
              >
                Start
              </button>
              <button
                onClick={() => {
                  const len = replica.text?.length ?? 0;
                  if (len > 0) onDeleteChar(info.id, len - 1);
                }}
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 transition hover:bg-rose-500/20"
                title="Backspace last character"
              >
                <Delete className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Internal RGA Tombstone Tape Toggle */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                onClick={() => setShowTombstones((s) => !s)}
                className="flex items-center gap-1 text-[10px] font-medium text-slate-400 transition hover:text-indigo-300"
              >
                <Eye className="h-3 w-3" />
                {showTombstones ? 'Hide' : 'Inspect'} RGA nodes ({replica.rgaNodes?.length ?? 0})
              </button>
              <span className="font-mono text-[10px] text-slate-500">
                {metrics.tombstones} tombstones
              </span>
            </div>

            {showTombstones && replica.rgaNodes && (
              <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/80 p-2">
                {replica.rgaNodes.map((node) => (
                  <span
                    key={node.id}
                    title={`id=${node.id} originLeft=${node.originLeft ?? 'ROOT'} deleted=${node.deleted}`}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                      node.deleted
                        ? 'border-rose-500/20 bg-rose-500/10 text-rose-400 line-through'
                        : 'border-slate-700/80 bg-slate-900 text-slate-200'
                    }`}
                  >
                    {node.char === ' ' ? '␣' : node.char}
                    <span className="ml-1 text-[8px] text-slate-500">{node.id}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {kind === 'lww-map' && (
          <div className="space-y-2.5">
            <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/80">
              {replica.mapEntries && replica.mapEntries.length > 0 ? (
                <table className="w-full text-left font-mono text-[11px]">
                  <thead className="border-b border-slate-800/80 text-[9px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-2.5 py-1.5">Key</th>
                      <th className="px-2.5 py-1.5">Value</th>
                      <th className="px-2.5 py-1.5 text-right">HLC</th>
                      <th className="w-7" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {replica.mapEntries.map(({ key, entry }) => (
                      <tr key={key} className={entry.deleted ? 'text-rose-400/70' : 'text-slate-200'}>
                        <td className="px-2.5 py-1.5 font-medium">{key}</td>
                        <td className={`px-2.5 py-1.5 ${entry.deleted ? 'line-through' : 'text-indigo-300'}`}>
                          {entry.deleted ? 'tombstone' : entry.value}
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-[9px] text-slate-500">
                          {entry.hlc.wall}.{entry.hlc.logical}@{entry.hlc.node}
                        </td>
                        <td className="pr-1.5 text-right">
                          {!entry.deleted && (
                            <button
                              onClick={() => onDeleteMapKey(info.id, key)}
                              className="rounded p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                              title={`Delete ${key}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-3 text-center font-mono text-xs text-slate-600 italic">
                  Empty map
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                value={mapKey}
                onChange={(e) => setMapKey(e.target.value)}
                placeholder="key"
                className="w-24 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2 py-1 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              <input
                value={mapVal}
                onChange={(e) => setMapVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && mapKey.trim()) {
                    onSetMapKey(info.id, mapKey.trim(), mapVal);
                    setMapKey('');
                    setMapVal('');
                  }
                }}
                placeholder="value"
                className="flex-1 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2 py-1 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              <button
                onClick={() => {
                  if (mapKey.trim()) {
                    onSetMapKey(info.id, mapKey.trim(), mapVal);
                    setMapKey('');
                    setMapVal('');
                  }
                }}
                className="rounded-lg bg-indigo-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Set
              </button>
            </div>
          </div>
        )}

        {kind === 'or-set' && (
          <div className="space-y-2.5">
            <div className="flex min-h-[72px] flex-wrap content-start gap-1.5 rounded-lg border border-slate-800/80 bg-slate-950/80 p-2.5">
              {replica.setEntries && replica.setEntries.length > 0 ? (
                replica.setEntries.map(({ value, dots }) => (
                  <span
                    key={value}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 py-1 pl-2.5 pr-1.5 font-mono text-[11px] text-indigo-200"
                  >
                    <span>{value}</span>
                    <span className="rounded bg-indigo-500/20 px-1 text-[9px] text-indigo-300" title={`Active dots: ${dots.join(', ')}`}>
                      {dots.length}d
                    </span>
                    <button
                      onClick={() => onRemoveSetItem(info.id, value)}
                      className="rounded-full p-0.5 text-indigo-300/60 transition hover:bg-rose-500/25 hover:text-rose-200"
                      title={`Remove "${value}" (observed ${dots.length} dots)`}
                    >
                      <Minus className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))
              ) : (
                <span className="self-center font-mono text-xs text-slate-600 italic">
                  Empty set
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                value={setItem}
                onChange={(e) => setSetItem(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && setItem.trim()) {
                    onAddSetItem(info.id, setItem.trim());
                    setSetItem('');
                  }
                }}
                placeholder="Add element (e.g. local-first)..."
                className="flex-1 rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              <button
                onClick={() => {
                  if (setItem.trim()) {
                    onAddSetItem(info.id, setItem.trim());
                    setSetItem('');
                  }
                }}
                className="flex items-center gap-1 rounded-lg bg-indigo-600/90 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>
        )}

        {kind === 'pn-counter' && replica.counter && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/90 px-4 py-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Current Value</div>
                <div className="font-mono text-3xl font-semibold tracking-tight text-white">
                  {replica.counter.value}
                </div>
              </div>
              <div className="text-right font-mono text-xs">
                <div className="text-emerald-400">+{replica.counter.positive} P</div>
                <div className="text-rose-400">-{replica.counter.negative} N</div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {[-5, -1, 1, 5, 10].map((d) => (
                <button
                  key={d}
                  onClick={() => onAddCounter(info.id, d)}
                  className={`rounded-lg border py-1.5 font-mono text-xs font-medium transition ${
                    d < 0
                      ? 'border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  {d > 0 ? `+${d}` : d}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Clock Metadata */}
      <div className="flex items-center justify-between border-t border-slate-800/70 bg-slate-950/50 px-3.5 py-1.5 font-mono text-[10px] text-slate-400">
        <span className="truncate" title={`Vector Clock: {${vcLabel || 'empty'}}`}>
          VC {'{'}
          {vcLabel || '∅'}
          {'}'}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-slate-500" title="Hybrid Logical Clock">
          <Clock className="h-2.5 w-2.5" />
          {formatHlc(hlc)}
        </span>
      </div>
    </div>
  );
}
