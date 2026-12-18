import {
  ArrowRight,
  Copy,
  Play,
  Shuffle,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { SyncMessage } from '../core/types';

interface NetworkBusPanelProps {
  messages: SyncMessage[];
  onDeliver: (id: string) => void;
  onDrop: (id: string) => void;
  onDuplicate: (id: string) => void;
  onShuffle: () => void;
  onDeliverAll: () => void;
}

const STATUS_STYLE: Record<SyncMessage['status'], string> = {
  'in-flight': 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  blocked: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  delivered: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  dropped: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
};

export function NetworkBusPanel({
  messages,
  onDeliver,
  onDrop,
  onDuplicate,
  onShuffle,
  onDeliverAll,
}: NetworkBusPanelProps) {
  const ordered = [...messages].reverse();
  const inFlight = messages.filter((m) => m.status === 'in-flight').length;
  const blocked = messages.filter((m) => m.status === 'blocked').length;

  return (
    <div className="panel-surface flex h-full flex-col overflow-hidden rounded-xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2.5">
        <div>
          <h3 className="text-xs font-semibold text-white">Network Message Bus</h3>
          <p className="font-mono text-[10px] text-slate-400">
            {inFlight} in-flight · {blocked} partitioned · {messages.length} total
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onShuffle}
            disabled={inFlight < 2}
            className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:border-amber-500/50 hover:text-amber-200 disabled:opacity-35"
            title="Randomly reorder in-flight packets"
          >
            <Shuffle className="h-3 w-3" />
            Reorder
          </button>
          <button
            onClick={onDeliverAll}
            disabled={inFlight === 0}
            className="flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[10px] font-medium text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-35"
          >
            <Play className="h-3 w-3" />
            Flush
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {ordered.length === 0 ? (
          <div className="flex h-full min-h-[140px] flex-col items-center justify-center text-center text-xs text-slate-500">
            <XCircle className="mb-1.5 h-5 w-5 text-slate-600" />
            <p>No packets on the bus yet.</p>
            <p className="text-[11px] text-slate-600">Edit any replica to emit sync deltas.</p>
          </div>
        ) : (
          ordered.map((msg) => {
            const actionable = msg.status === 'in-flight' || msg.status === 'blocked';
            return (
              <div
                key={msg.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/70 bg-slate-950/75 px-2.5 py-2 transition hover:border-slate-700"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-semibold text-slate-400">
                      {msg.id}
                    </span>
                    <span className="flex items-center gap-0.5 font-mono text-[10px] font-semibold text-white">
                      {msg.from}
                      <ArrowRight className="h-2.5 w-2.5 text-slate-500" />
                      {msg.to}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.2 font-mono text-[9px] uppercase ${STATUS_STYLE[msg.status]}`}
                    >
                      {msg.status}
                    </span>
                    {msg.duplicated && (
                      <span className="rounded bg-violet-500/20 px-1 font-mono text-[9px] text-violet-300">
                        DUP
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-300">
                    {msg.summary}
                  </div>
                </div>

                {actionable && (
                  <div className="flex shrink-0 items-center gap-1">
                    {msg.status === 'in-flight' && (
                      <button
                        onClick={() => onDeliver(msg.id)}
                        className="rounded border border-emerald-500/30 bg-emerald-500/10 p-1 text-emerald-300 hover:bg-emerald-500/20"
                        title="Deliver packet"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      onClick={() => onDuplicate(msg.id)}
                      className="rounded border border-violet-500/30 bg-violet-500/10 p-1 text-violet-300 hover:bg-violet-500/20"
                      title="Duplicate packet (test idempotence)"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => onDrop(msg.id)}
                      className="rounded border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
                      title="Drop packet"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
