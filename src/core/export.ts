import type { ClusterSnapshot } from './cluster.js';

/**
 * Generates a Mermaid sequenceDiagram from the cluster's message trace.
 * Useful for embedding distributed protocol timelines in docs & PRs.
 */
export function exportMermaidSequence(snapshot: ClusterSnapshot): string {
  const lines: string[] = ['sequenceDiagram'];
  for (const r of snapshot.replicas) {
    lines.push(`    participant ${r.info.id} as ${r.info.name} (${r.info.region})`);
  }
  lines.push('');

  const interesting = snapshot.messages.slice(-40);
  for (const msg of interesting) {
    const label = msg.summary.replace(/"/g, "'").replace(/;/g, ',');
    if (msg.status === 'delivered') {
      lines.push(`    ${msg.from}->>${msg.to}: ${msg.id} ${label}`);
    } else if (msg.status === 'dropped') {
      lines.push(`    ${msg.from}--x${msg.to}: [DROPPED] ${msg.id} ${label}`);
    } else if (msg.status === 'blocked') {
      lines.push(`    ${msg.from}--x${msg.to}: [PARTITIONED] ${msg.id} ${label}`);
    } else {
      lines.push(`    ${msg.from}-->>${msg.to}: [IN-FLIGHT] ${msg.id} ${label}`);
    }
  }

  return lines.join('\n');
}

/**
 * Exports a structured, reproducible JSON snapshot of the cluster state,
 * causal DAG, message bus, and convergence report.
 */
export function exportClusterJson(snapshot: ClusterSnapshot): string {
  return JSON.stringify(
    {
      schema: 'syncloom.trace.v1',
      exportedAt: new Date().toISOString(),
      kind: snapshot.kind,
      tick: snapshot.tick,
      convergence: snapshot.convergence,
      replicas: snapshot.replicas.map((r) => ({
        id: r.info.id,
        online: r.info.online,
        hash: r.hash,
        vectorClock: r.vectorClock,
        hlc: r.hlc,
        metrics: r.metrics,
      })),
      blockedEdges: snapshot.blockedEdges,
      messages: snapshot.messages,
      trace: snapshot.trace,
    },
    null,
    2
  );
}
