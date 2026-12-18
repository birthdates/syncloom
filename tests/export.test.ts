import { describe, expect, it } from 'vitest';
import { exportClusterJson, exportMermaidSequence } from '../src/core/export';
import { SCENARIOS } from '../src/core/scenarios';

describe('Exporters', () => {
  it('generates valid Mermaid sequenceDiagram syntax', () => {
    const snap = SCENARIOS[0]!.setup().snapshot();
    const mermaid = exportMermaidSequence(snap);
    expect(mermaid).toContain('sequenceDiagram');
    expect(mermaid).toContain('participant A as Replica A');
    expect(mermaid).toContain('participant B as Replica B');
  });

  it('generates valid JSON trace with schema version', () => {
    const snap = SCENARIOS[1]!.setup().snapshot();
    const raw = exportClusterJson(snap);
    const parsed = JSON.parse(raw) as { schema: string; replicas: unknown[] };
    expect(parsed.schema).toBe('syncloom.trace.v1');
    expect(parsed.replicas.length).toBe(3);
  });
});
