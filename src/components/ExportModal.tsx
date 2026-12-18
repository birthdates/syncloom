import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { ClusterSnapshot } from '../core/cluster';
import { exportClusterJson, exportMermaidSequence } from '../core/export';

interface ExportModalProps {
  snapshot: ClusterSnapshot;
  onClose: () => void;
}

export function ExportModal({ snapshot, onClose }: ExportModalProps) {
  const [tab, setTab] = useState<'mermaid' | 'json'>('mermaid');
  const [copied, setCopied] = useState(false);

  const content =
    tab === 'mermaid' ? exportMermaidSequence(snapshot) : exportClusterJson(snapshot);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const ext = tab === 'mermaid' ? 'mmd' : 'json';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syncloom-trace.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="panel-surface flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Export Protocol Trace</h2>
            <p className="text-[11px] text-slate-400">
              Shareable Mermaid sequence diagram or reproducible JSON snapshot
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-2.5">
          <div className="flex gap-1 rounded-lg bg-slate-900 p-0.5">
            <button
              onClick={() => setTab('mermaid')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${
                tab === 'mermaid' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Mermaid Diagram
            </button>
            <button
              onClick={() => setTab('json')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${
                tab === 'json' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              JSON Trace
            </button>
          </div>

          <div className="flex gap-1.5">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:border-indigo-500/50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              onClick={handleDownload}
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </div>

        <pre className="flex-1 overflow-auto bg-slate-950/90 p-4 font-mono text-[11px] leading-relaxed text-slate-300">
          {content}
        </pre>
      </div>
    </div>
  );
}
