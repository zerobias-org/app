import { buildMap } from './collection';

const node = (id: string, status: string) => ({ id, name: `Node ${id}`, status, version: '1.9.1' });
const connection = (id: string, nodeId: string, status = 'up') => ({
  id, name: `Conn ${id}`, status, deployment: { nodeId, nodeName: `Node ${nodeId}`, moduleId: 'module-github' }, boundary: { name: 'Prod' },
});
const pipeline = (id: string, connectionIds: string[], status = 'ok', boundaryId = 'b1', admin = 'on') => ({
  id, name: `Pipe ${id}`, executionStatus: status, adminStatus: admin, boundaryId, boundary: { id: boundaryId, name: `Boundary ${boundaryId}` },
  targets: Object.fromEntries(connectionIds.map((c, i) => [`module-${i}`, c])),
});

describe('buildMap', () => {
  it('links boundary → node → connection → pipeline → AuditGraph', () => {
    const m = buildMap({ nodes: [{ ...node('n1', 'up'), boundaryId: 'b1' }], connections: [connection('c1', 'n1')], pipelines: [pipeline('p1', ['c1'])] });
    expect(m.items.get('boundary:b1')!.down).toEqual(['node:n1']);
    expect(m.items.get('boundary:b1')!.name).toBe('Boundary b1');
    expect(m.items.get('node:n1')!.down).toEqual(['connection:c1']);
    expect(m.items.get('connection:c1')!.down).toEqual(['pipeline:p1']);
    expect(m.items.get('pipeline:p1')!.down).toEqual(['auditgraph:b1']);
    expect(m.items.get('auditgraph:b1')).toMatchObject({ name: 'Boundary b1 AuditGraph', health: 'ok', sub: '1 of 1 pipeline feeding' });
    expect(m.counts.ok).toBe(1);
    expect(m.causes).toEqual([]);
  });

  it('blocks everything downstream of a node that is down, and names the node as the root cause', () => {
    const m = buildMap({
      nodes: [node('n1', 'down'), node('n2', 'up')],
      connections: [connection('c1', 'n1'), connection('c2', 'n2')],
      pipelines: [pipeline('p1', ['c1']), pipeline('p2', ['c1'], 'ok', 'b2'), pipeline('p3', ['c2'])],
    });
    expect(m.items.get('connection:c1')!.health).toBe('blocked');
    expect(m.items.get('pipeline:p1')!.health).toBe('blocked');
    expect(m.items.get('pipeline:p1')!.reason).toContain('Node n1');
    expect(m.items.get('pipeline:p3')!.health).toBe('ok');
    expect(m.items.get('auditgraph:b2')!.health).toBe('down');
    expect(m.items.get('auditgraph:b1')!.health).toBe('warn');
    expect(m.causes).toHaveLength(1);
    expect(m.causes[0]).toMatchObject({ pipelines: 2, graphs: 2 });
    expect(m.causes[0].item.key).toBe('node:n1');
  });

  it('treats a failing pipeline on working connections as its own root cause, and leaves turned-off ones idle', () => {
    const m = buildMap({
      nodes: [node('n1', 'down')], connections: [connection('c1', 'n1')],
      pipelines: [pipeline('p1', ['c1'], 'error'), pipeline('p2', ['c1'], 'ok', 'b1', 'off')],
    });
    expect(m.items.get('pipeline:p1')!.health).toBe('down');
    expect(m.items.get('pipeline:p2')!.health).toBe('idle');
    expect(m.causes.map((c) => c.item.key)).toEqual(['node:n1', 'pipeline:p1']);
  });

  it('links a pipeline whose target is a connection scope, default or looked up', () => {
    const m = buildMap({
      nodes: [node('n1', 'up')],
      connections: [{ ...connection('c1', 'n1'), defaultScope: { id: 's1' } }, connection('c2', 'n1')],
      pipelines: [pipeline('p1', ['s1']), pipeline('p2', ['s2'])],
      scopes: { s2: 'c2' },
    });
    expect(m.items.get('pipeline:p1')!.up).toEqual(['connection:c1']);
    expect(m.items.get('pipeline:p2')!.up).toEqual(['connection:c2']);
  });

  it('hangs a pipeline that needs no connection from its boundary, and a node with no boundary under its connections\' boundary', () => {
    const m = buildMap({ nodes: [node('n1', 'up')], connections: [connection('c1', 'n1')], pipelines: [pipeline('p1', [], 'ok', 'b9')] });
    expect(m.items.get('pipeline:p1')!.up).toEqual(['boundary:b9']);
    expect(m.items.get('pipeline:p1')!.sub).toContain('no connection needed');
    expect(m.items.get('pipeline:p1')!.health).toBe('ok');
    expect(m.items.get('node:n1')!.up).toEqual([]);
  });

  it('shows a node the org cannot list, by the name its connection gives', () => {
    const m = buildMap({ nodes: [], connections: [connection('c1', 'nx')], pipelines: [] });
    expect(m.items.get('node:nx')).toMatchObject({ name: 'Node nx', sub: 'not in this org' });
  });

  it('orders each column under what it hangs from, broken nodes first', () => {
    const m = buildMap({
      nodes: [node('a', 'up'), node('b', 'down')],
      connections: [connection('ca', 'a'), connection('cb', 'b')],
      pipelines: [],
    });
    expect(m.columns.node.map((n) => n.id)).toEqual(['b', 'a']);
    expect(m.columns.connection.map((c) => c.id)).toEqual(['cb', 'ca']);
  });
});
