import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/core/scenarios';
import { SyncCluster } from '../src/core/cluster';

describe('SyncCluster & Scenarios', () => {
  it('converges every built-in fault scenario after healAndConverge', () => {
    for (const scenario of SCENARIOS) {
      const cluster = scenario.setup();
      cluster.healAndConverge();
      const report = cluster.getConvergenceReport();
      expect(report.converged, `Scenario ${scenario.id} failed to converge`).toBe(true);
      expect(report.uniqueHashes).toBe(1);
    }
  });

  it('blocks messages across partitioned links until healed', () => {
    const cluster = new SyncCluster('pn-counter', 3, 7);
    cluster.setLinkBlocked('A', 'B', true);
    cluster.addCounter('A', 42);
    const snapBefore = cluster.snapshot();
    const msgToB = snapBefore.messages.find((m) => m.from === 'A' && m.to === 'B');
    expect(msgToB?.status).toBe('blocked');

    cluster.deliverAllReachable();
    expect(cluster.getConvergenceReport().converged).toBe(false);

    cluster.healAndConverge();
    expect(cluster.getConvergenceReport().converged).toBe(true);
    expect(cluster.snapshot().replicas[1]?.counter?.value).toBe(42);
  });
});
