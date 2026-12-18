import { SyncCluster } from './cluster.js';
import type { CrdtKind } from './types.js';

export interface ScenarioDefinition {
  readonly id: string;
  readonly name: string;
  readonly badge: string;
  readonly kind: CrdtKind;
  readonly description: string;
  readonly setup: () => SyncCluster;
}

export const SCENARIOS: readonly ScenarioDefinition[] = [
  {
    id: 'concurrent-text',
    name: 'Concurrent Text Interleaving',
    badge: 'RGA',
    kind: 'rga',
    description:
      'Replica A and Replica B concurrently insert different words at the exact same cursor offset while partitioned. Step through delivery to see deterministic non-interleaving convergence.',
    setup: () => {
      const c = new SyncCluster('rga', 3, 101);
      c.insertText('A', 0, 'Sync');
      c.deliverAllReachable();
      // Partition A and B
      c.setLinkBlocked('A', 'B', true);
      c.setLinkBlocked('A', 'C', true);
      c.insertText('A', 4, ' Loom');
      c.insertText('B', 4, ' Mesh');
      c.insertText('C', 0, '✨ ');
      return c;
    },
  },
  {
    id: 'add-wins-race',
    name: 'OR-Set Add-Wins Race',
    badge: 'OR-Set',
    kind: 'or-set',
    description:
      'Replica A removes "draft" while Replica B concurrently re-adds "draft" during a split-brain partition. Add-wins dot semantics preserve the element after merge.',
    setup: () => {
      const c = new SyncCluster('or-set', 3, 202);
      c.addSetItem('A', 'draft');
      c.addSetItem('A', 'crdt');
      c.deliverAllReachable();
      c.setLinkBlocked('A', 'B', true);
      c.removeSetItem('A', 'draft');
      c.addSetItem('B', 'draft');
      c.addSetItem('C', 'local-first');
      return c;
    },
  },
  {
    id: 'hlc-tiebreak',
    name: 'LWW-Map HLC Tie-Break',
    badge: 'LWW-Map',
    kind: 'lww-map',
    description:
      'Two partitioned replicas concurrently update the same config key "theme" and "region". Hybrid Logical Clocks (wall, logical, node) guarantee a deterministic total order winner.',
    setup: () => {
      const c = new SyncCluster('lww-map', 3, 303);
      c.setMapKey('A', 'theme', 'light');
      c.setMapKey('A', 'region', 'us-east');
      c.deliverAllReachable();
      c.partitionAll();
      c.setMapKey('A', 'theme', 'obsidian');
      c.setMapKey('B', 'theme', 'midnight');
      c.setMapKey('C', 'region', 'eu-central');
      c.deleteMapKey('B', 'region');
      return c;
    },
  },
  {
    id: 'offline-split-brain',
    name: 'Offline Split-Brain Counter',
    badge: 'PN-Counter',
    kind: 'pn-counter',
    description:
      'Replica C goes completely offline while A and B serve concurrent increments and decrements. Reconnect C and flush the bus to prove zero lost updates.',
    setup: () => {
      const c = new SyncCluster('pn-counter', 3, 404);
      c.addCounter('A', 10);
      c.deliverAllReachable();
      c.setReplicaOnline('C', false);
      c.addCounter('A', 5);
      c.addCounter('B', -3);
      c.addCounter('C', 7);
      c.addCounter('B', 4);
      return c;
    },
  },
  {
    id: 'causal-reorder',
    name: 'Out-of-Order Causal Delivery',
    badge: 'RGA',
    kind: 'rga',
    description:
      'High reorder jitter scrambles character inserts and deletes in flight. The pending causal buffer holds out-of-order ops until their originLeft arrives.',
    setup: () => {
      const c = new SyncCluster('rga', 3, 505, { reorderJitter: 5 });
      c.insertText('A', 0, 'hello');
      c.deliverAllReachable();
      c.insertText('A', 5, ' world');
      c.deleteChar('A', 0);
      c.insertChar('A', 0, 'H');
      c.shuffleInFlight();
      return c;
    },
  },
  {
    id: 'lossy-network',
    name: 'Packet Loss & Anti-Entropy',
    badge: 'OR-Set',
    kind: 'or-set',
    description:
      'Simulates a 35% drop rate and 25% packet duplication. Some deltas are lost in transit—run Anti-Entropy Sync to repair every replica back to consensus.',
    setup: () => {
      const c = new SyncCluster('or-set', 3, 606, {
        dropRate: 0.35,
        duplicateRate: 0.25,
        reorderJitter: 2,
      });
      c.addSetItem('A', 'alpha');
      c.addSetItem('B', 'beta');
      c.addSetItem('C', 'gamma');
      c.addSetItem('A', 'delta');
      c.removeSetItem('B', 'alpha');
      c.addSetItem('C', 'epsilon');
      return c;
    },
  },
];
