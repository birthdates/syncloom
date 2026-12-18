import { useCallback, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { SyncCluster } from './core/cluster';
import { SCENARIOS } from './core/scenarios';
import type { CrdtKind, FaultConfig, ReplicaId } from './core/types';
import { Header } from './components/Header';
import { ReplicaCard } from './components/ReplicaCard';
import { NetworkBusPanel } from './components/NetworkBusPanel';
import { PartitionMatrix } from './components/PartitionMatrix';
import { CausalDagView } from './components/CausalDagView';
import { ConvergencePanel } from './components/ConvergencePanel';
import { FuzzerModal } from './components/FuzzerModal';
import { ExportModal } from './components/ExportModal';

const INITIAL_SCENARIO = SCENARIOS[0]!;

export function App() {
  const clusterRef = useRef<SyncCluster>(INITIAL_SCENARIO.setup());
  const [version, setVersion] = useState(0);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(INITIAL_SCENARIO.id);
  const [showFuzzer, setShowFuzzer] = useState(false);
  const [showExport, setShowExport] = useState(false);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const snapshot = useMemo(() => {
    void version;
    return clusterRef.current.snapshot();
  }, [version]);

  const activeScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === activeScenarioId) ?? null,
    [activeScenarioId]
  );

  const inFlightCount = snapshot.messages.filter((m) => m.status === 'in-flight').length;
  const blockedCount = snapshot.messages.filter((m) => m.status === 'blocked').length;

  const handleSelectKind = useCallback(
    (kind: CrdtKind) => {
      clusterRef.current = new SyncCluster(kind, 3, Date.now() & 0xffff);
      setActiveScenarioId(null);
      refresh();
    },
    [refresh]
  );

  const handleSelectScenario = useCallback(
    (id: string) => {
      const scenario = SCENARIOS.find((s) => s.id === id);
      if (!scenario) return;
      clusterRef.current = scenario.setup();
      setActiveScenarioId(scenario.id);
      refresh();
    },
    [refresh]
  );

  const handleDeliverAll = useCallback(() => {
    clusterRef.current.deliverAllReachable();
    refresh();
  }, [refresh]);

  const handleAntiEntropy = useCallback(() => {
    clusterRef.current.antiEntropySync();
    refresh();
  }, [refresh]);

  const handleHealAndConverge = useCallback(() => {
    clusterRef.current.healAndConverge();
    refresh();
  }, [refresh]);

  const handleToggleOnline = useCallback(
    (id: ReplicaId, online: boolean) => {
      clusterRef.current.setReplicaOnline(id, online);
      refresh();
    },
    [refresh]
  );

  const handleInsertText = useCallback(
    (id: ReplicaId, index: number, text: string) => {
      clusterRef.current.insertText(id, index, text);
      refresh();
    },
    [refresh]
  );

  const handleDeleteChar = useCallback(
    (id: ReplicaId, index: number) => {
      clusterRef.current.deleteChar(id, index);
      refresh();
    },
    [refresh]
  );

  const handleSetMapKey = useCallback(
    (id: ReplicaId, key: string, value: string) => {
      clusterRef.current.setMapKey(id, key, value);
      refresh();
    },
    [refresh]
  );

  const handleDeleteMapKey = useCallback(
    (id: ReplicaId, key: string) => {
      clusterRef.current.deleteMapKey(id, key);
      refresh();
    },
    [refresh]
  );

  const handleAddSetItem = useCallback(
    (id: ReplicaId, value: string) => {
      clusterRef.current.addSetItem(id, value);
      refresh();
    },
    [refresh]
  );

  const handleRemoveSetItem = useCallback(
    (id: ReplicaId, value: string) => {
      clusterRef.current.removeSetItem(id, value);
      refresh();
    },
    [refresh]
  );

  const handleAddCounter = useCallback(
    (id: ReplicaId, delta: number) => {
      clusterRef.current.addCounter(id, delta);
      refresh();
    },
    [refresh]
  );

  const handleDeliverMessage = useCallback(
    (id: string) => {
      clusterRef.current.deliverMessage(id);
      refresh();
    },
    [refresh]
  );

  const handleDropMessage = useCallback(
    (id: string) => {
      clusterRef.current.dropMessage(id);
      refresh();
    },
    [refresh]
  );

  const handleDuplicateMessage = useCallback(
    (id: string) => {
      clusterRef.current.duplicateMessage(id);
      refresh();
    },
    [refresh]
  );

  const handleShuffle = useCallback(() => {
    clusterRef.current.shuffleInFlight();
    refresh();
  }, [refresh]);

  const handleToggleLink = useCallback(
    (from: ReplicaId, to: ReplicaId) => {
      clusterRef.current.toggleLink(from, to, true);
      refresh();
    },
    [refresh]
  );

  const handlePartitionAll = useCallback(() => {
    clusterRef.current.partitionAll();
    refresh();
  }, [refresh]);

  const handleHealAll = useCallback(() => {
    clusterRef.current.healAll();
    refresh();
  }, [refresh]);

  const handleUpdateFaults = useCallback(
    (patch: Partial<FaultConfig>) => {
      clusterRef.current.setFaults(patch);
      refresh();
    },
    [refresh]
  );

  return (
    <div className="studio-grid-bg flex min-h-screen flex-col bg-[#090b10]">
      <Header
        kind={snapshot.kind}
        activeScenarioId={activeScenarioId}
        converged={snapshot.convergence.converged}
        uniqueHashes={snapshot.convergence.uniqueHashes}
        inFlightCount={inFlightCount}
        blockedCount={blockedCount}
        onSelectKind={handleSelectKind}
        onSelectScenario={handleSelectScenario}
        onDeliverAll={handleDeliverAll}
        onAntiEntropy={handleAntiEntropy}
        onHealAndConverge={handleHealAndConverge}
        onOpenFuzzer={() => setShowFuzzer(true)}
        onOpenExport={() => setShowExport(true)}
      />

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3.5 p-4">
        {/* Scenario Context Banner */}
        {activeScenario && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-4 py-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <span className="font-semibold text-indigo-200">{activeScenario.name}:</span>{' '}
                <span className="text-slate-300">{activeScenario.description}</span>
              </div>
            </div>
            <button
              onClick={() => handleSelectScenario(activeScenario.id)}
              className="shrink-0 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/20"
            >
              Reset Scenario
            </button>
          </div>
        )}

        {/* Top Row: Interactive Peer Replicas */}
        <section className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
          {snapshot.replicas.map((replica) => (
            <ReplicaCard
              key={replica.info.id}
              replica={replica}
              kind={snapshot.kind}
              isConverged={snapshot.convergence.converged}
              onToggleOnline={handleToggleOnline}
              onInsertText={handleInsertText}
              onDeleteChar={handleDeleteChar}
              onSetMapKey={handleSetMapKey}
              onDeleteMapKey={handleDeleteMapKey}
              onAddSetItem={handleAddSetItem}
              onRemoveSetItem={handleRemoveSetItem}
              onAddCounter={handleAddCounter}
            />
          ))}
        </section>

        {/* Middle Row: Causal DAG */}
        <section>
          <CausalDagView
            nodes={snapshot.dag}
            replicas={snapshot.replicas.map((r) => r.info)}
          />
        </section>

        {/* Bottom Row: Message Bus | Partition Matrix | Convergence & Trace */}
        <section className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <NetworkBusPanel
              messages={snapshot.messages}
              onDeliver={handleDeliverMessage}
              onDrop={handleDropMessage}
              onDuplicate={handleDuplicateMessage}
              onShuffle={handleShuffle}
              onDeliverAll={handleDeliverAll}
            />
          </div>
          <div className="lg:col-span-3">
            <PartitionMatrix
              replicas={snapshot.replicas.map((r) => r.info)}
              blockedEdges={snapshot.blockedEdges}
              faults={snapshot.faults}
              onToggleLink={handleToggleLink}
              onPartitionAll={handlePartitionAll}
              onHealAll={handleHealAll}
              onUpdateFaults={handleUpdateFaults}
            />
          </div>
          <div className="lg:col-span-4">
            <ConvergencePanel
              convergence={snapshot.convergence}
              trace={snapshot.trace}
            />
          </div>
        </section>
      </main>

      {showFuzzer && (
        <FuzzerModal initialKind={snapshot.kind} onClose={() => setShowFuzzer(false)} />
      )}
      {showExport && (
        <ExportModal snapshot={snapshot} onClose={() => setShowExport(false)} />
      )}
    </div>
  );
}
