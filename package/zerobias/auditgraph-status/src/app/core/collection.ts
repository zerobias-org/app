import type { ZerobiasClientApi } from '@zerobias-com/zerobias-client';

/**
 * The five columns of the map, in the order evidence flows: a boundary has nodes, a node runs connections, a pipeline
 * collects through a connection (or needs none, like a file-based one) and writes into its boundary's AuditGraph.
 */
export type Kind = 'boundary' | 'node' | 'connection' | 'pipeline' | 'auditgraph';
export const KINDS: Kind[] = ['boundary', 'node', 'connection', 'pipeline', 'auditgraph'];

/**
 * How an item is doing once what it depends on is counted:
 *  - ok       working
 *  - warn     working with problems (degraded, warnings)
 *  - down     broken itself
 *  - blocked  fine itself, but something upstream is down, so it can't work
 *  - idle     not in use (standby, never run, turned off)
 */
export type Health = 'ok' | 'warn' | 'down' | 'blocked' | 'idle';

export interface MapItem {
  key: string;
  kind: Kind;
  id: string;
  name: string;
  sub: string;
  /** Its own state, as the platform reports it. */
  status: string;
  /** Its health, counting what's upstream. */
  health: Health;
  /** One line on why, when it isn't ok. */
  reason: string | null;
  /** Keys of the items it depends on (the column to its left) and that depend on it. */
  up: string[];
  down: string[];
  detail: Record<string, string>;
  /** For a blocked item: the key of the broken item that blocks it. */
  rootKey?: string;
}

/** A root cause: one broken item and everything downstream it takes down with it. */
export interface RootCause {
  item: MapItem;
  pipelines: number;
  /** AuditGraphs that stop getting some of their data. */
  graphs: number;
}

export interface CollectionMap {
  items: Map<string, MapItem>;
  columns: Record<Kind, MapItem[]>;
  causes: RootCause[];
  counts: Record<Health, number>;
}

const PAGE = 100;
const MAX_PAGES = 20;

async function all<T>(fetchPage: (page: number) => Promise<{ items: T[] }>): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items } = await fetchPage(page);
    out.push(...items);
    if (items.length < PAGE) break;
  }
  return out;
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export interface RawData {
  nodes: Raw[];
  connections: Raw[];
  pipelines: Raw[];
  /** Scope id → connection id, for pipeline targets that name a connection's scope rather than the connection. */
  scopes?: Record<string, string>;
}

const MAX_SCOPE_LOOKUPS = 50;

/**
 * The org's nodes, connections and pipelines, fetched in parallel. A pipeline's target is a connection or one of its
 * scopes: default scopes come with the connections; any other scope a target names is looked up once.
 */
export async function loadRaw(api: ZerobiasClientApi): Promise<RawData> {
  const [nodes, connections, pipelines] = (await Promise.all([
    all((p) => api.hubClient.getNodeApi().list(p, PAGE)) as Promise<unknown[]>,
    all((p) => api.hubClient.getConnectionApi().list(p, PAGE)) as Promise<unknown[]>,
    all((p) => api.platformClient.getPipelineApi().list(p, PAGE)) as Promise<unknown[]>,
  ])) as [Raw[], Raw[], Raw[]];
  const scopes = defaultScopes(connections);
  const known = new Set(connections.map((c) => str(c['id'])));
  const unknown = [...new Set(pipelines.flatMap(targetIds))].filter((id) => !known.has(id) && !scopes[id]).slice(0, MAX_SCOPE_LOOKUPS);
  const found = await Promise.all(unknown.map((id) =>
    api.hubClient.getScopeApi().getSlim(api.toUUID(id)).then((scope) => [id, str((scope as unknown as Raw)['connectionId'])] as const, () => null),
  ));
  for (const pair of found) if (pair?.[1]) scopes[pair[0]] = pair[1];
  return { nodes, connections, pipelines, scopes };
}

function targetIds(pipeline: Raw): string[] {
  return Object.values((pipeline['targets'] ?? {}) as Raw).map(str).filter(Boolean);
}

function defaultScopes(connections: Raw[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of connections) {
    const scope = (c['defaultScope'] ?? {}) as Raw;
    if (scope['id']) out[str(scope['id'])] = str(c['id']);
  }
  return out;
}

/** Builds the map: links every item to what it depends on, and works out health. */
export function buildMap(raw: RawData): CollectionMap {
  const scopes = { ...defaultScopes(raw.connections), ...(raw.scopes ?? {}) };
  const items = new Map<string, MapItem>();
  const add = (item: MapItem) => {
    items.set(item.key, item);
    return item;
  };
  const link = (upKey: string, downKey: string) => {
    const u = items.get(upKey);
    const d = items.get(downKey);
    if (!u || !d || u.down.includes(downKey)) return;
    u.down.push(downKey);
    d.up.push(upKey);
  };

  // Boundary names come with connections and pipelines; nodes only carry the id.
  const boundaryNames = new Map<string, string>();
  for (const r of [...raw.connections, ...raw.pipelines]) {
    const b = (r['boundary'] ?? {}) as Raw;
    const id = str(r['boundaryId'] ?? b['id']);
    if (id && b['name']) boundaryNames.set(id, str(b['name']));
  }
  const boundary = (id: string) => {
    const key = `boundary:${id}`;
    if (!items.has(key)) {
      add({ key, kind: 'boundary', id, name: boundaryNames.get(id) ?? 'Boundary', sub: '', status: '', health: 'ok', reason: null, up: [], down: [], detail: {} });
    }
    return key;
  };
  const auditGraph = (boundaryId: string) => {
    const key = `auditgraph:${boundaryId}`;
    if (!items.has(key)) {
      add({ key, kind: 'auditgraph', id: boundaryId, name: `${boundaryNames.get(boundaryId) ?? 'Boundary'} AuditGraph`, sub: '', status: '', health: 'idle', reason: null, up: [], down: [], detail: {} });
    }
    return key;
  };

  const nodeBoundary = new Map<string, string>();
  for (const n of raw.nodes) {
    const status = str(n['status']) || 'unknown';
    const item = add({
      key: `node:${str(n['id'])}`, kind: 'node', id: str(n['id']), name: str(n['name']),
      sub: [n['personalNode'] ? 'personal' : n['virtual'] ? 'virtual' : 'node', str(n['version']) && `v${str(n['version'])}`].filter(Boolean).join(' · '),
      status, health: nodeHealth(status), reason: reasonText(n, status), up: [], down: [],
      detail: { Status: status, Version: str(n['version']) || '—', 'Last seen': str(n['lastSeen']) || '—' },
    });
    if (n['boundaryId']) {
      nodeBoundary.set(item.key, str(n['boundaryId']));
      link(boundary(str(n['boundaryId'])), item.key);
    }
  }

  for (const c of raw.connections) {
    const deployment = (c['deployment'] ?? {}) as Raw;
    const nodeId = str(deployment['nodeId']);
    const nodeKey = `node:${nodeId}`;
    if (nodeId && !items.has(nodeKey)) {
      // A node outside this org's list (shared, or deleted): show it by the name the connection gives.
      add({
        key: nodeKey, kind: 'node', id: nodeId, name: str(deployment['nodeName']) || 'Unknown node', sub: 'not in this org',
        status: 'unknown', health: 'idle', reason: null, up: [], down: [], detail: { Status: 'not visible in this org' },
      });
    }
    const status = str(c['status']) || 'unknown';
    const b = (c['boundary'] ?? {}) as Raw;
    const boundaryId = str(c['boundaryId'] ?? b['id']);
    const item = add({
      key: `connection:${str(c['id'])}`, kind: 'connection', id: str(c['id']), name: str(c['name']),
      sub: [str(deployment['nodeName']), str(b['name'])].filter(Boolean).join(' · '),
      status, health: connectionHealth(status), reason: str(c['statusMessage']) || reasonText(c, status), up: [], down: [],
      detail: {
        Status: status, Node: str(deployment['nodeName']) || '—', Boundary: str(b['name']) || '—', 'Module version': str(deployment['moduleVersion']) || '—',
        'Last used': str(c['lastUse']) || '—', 'Last use ok': c['lastUseSuccess'] === undefined ? '—' : c['lastUseSuccess'] ? 'yes' : 'no',
      },
    });
    if (nodeId) {
      link(nodeKey, item.key);
      // A node not placed in a boundary sits under the boundaries its connections serve.
      if (!nodeBoundary.has(nodeKey) && boundaryId) link(boundary(boundaryId), nodeKey);
    }
  }

  for (const p of raw.pipelines) {
    const status = str(p['executionStatus']) || 'never_run';
    const admin = str(p['adminStatus']);
    const b = (p['boundary'] ?? {}) as Raw;
    const boundaryId = str(p['boundaryId'] ?? b['id']);
    const last = (p['lastPipelineJob'] ?? {}) as Raw;
    const lastError = (last['jobError'] ?? {}) as Raw;
    const targets = targetIds(p);
    const item = add({
      key: `pipeline:${str(p['id'])}`, kind: 'pipeline', id: str(p['id']), name: str(p['name']),
      sub: [str(p['productName']), targets.length ? '' : 'no connection needed', ['off', 'draft'].includes(admin) ? admin : ''].filter(Boolean).join(' · '),
      status, health: pipelineHealth(status, admin), reason: str(lastError['message']) || null, up: [], down: [],
      detail: {
        Status: status.replace('_', ' '), Admin: admin || '—', Frequency: str(p['frequency']) || '—',
        Connection: targets.length ? String(targets.length) : 'none needed',
        Succeeded: p['pipelineJobCount'] ? `${str(p['successRate'])}% of ${str(p['pipelineJobCount'])} runs` : 'no runs',
        'Last run': str(last['timestamp']) || '—',
      },
    });
    for (const target of targets) link(`connection:${scopes[target] ?? target}`, item.key);
    if (boundaryId) {
      // A pipeline that needs no connection (or whose connection this org can't see) hangs from its boundary.
      if (!item.up.length) link(boundary(boundaryId), item.key);
      link(item.key, auditGraph(boundaryId));
    }
  }

  propagate(items);
  return summarize(items);
}

/**
 * Walks the map left to right: an item whose upstream is down (or blocked) is blocked, unless it's down itself.
 * Boundaries are the scope, not a link in the chain, so they never block anything.
 */
function propagate(items: Map<string, MapItem>): void {
  for (const kind of KINDS) {
    for (const item of items.values()) {
      if (item.kind !== kind) continue;
      if (kind === 'boundary') {
        const nodes = item.down.filter((k) => k.startsWith('node:')).length;
        const pipes = item.down.length - nodes;
        item.sub = [nodes && `${nodes} node${nodes === 1 ? '' : 's'}`, pipes && `${pipes} without a connection`].filter(Boolean).join(' · ');
        item.detail = { Nodes: String(nodes), 'Pipelines without a connection': String(pipes) };
        continue;
      }
      if (kind === 'auditgraph') {
        const pipes = item.up.map((k) => items.get(k)!);
        const feeding = pipes.filter((p) => p.health === 'ok' || p.health === 'warn').length;
        const broken = pipes.filter((p) => p.health === 'down' || p.health === 'blocked').length;
        item.health = broken ? (feeding ? 'warn' : 'down') : feeding ? (pipes.some((p) => p.health === 'warn') ? 'warn' : 'ok') : 'idle';
        item.sub = `${feeding} of ${pipes.length} pipeline${pipes.length === 1 ? '' : 's'} feeding`;
        item.reason = broken ? `${broken} pipeline${broken === 1 ? '' : 's'} can't write to it` : null;
        item.detail = { 'Pipelines feeding it': String(feeding), 'Pipelines broken': String(broken), 'Pipelines idle': String(pipes.length - feeding - broken) };
        continue;
      }
      if (item.health === 'down' || item.health === 'idle') continue;
      const brokenUp = item.up.map((k) => items.get(k)!).find((u) => u.kind !== 'boundary' && (u.health === 'down' || u.health === 'blocked'));
      if (brokenUp) {
        const root = brokenUp.health === 'down' ? brokenUp : items.get(brokenUp.rootKey ?? '') ?? brokenUp;
        item.health = 'blocked';
        item.rootKey = root.key;
        item.reason = `Blocked: ${root.kind} ${root.name} is down`;
      }
    }
  }
}

function summarize(items: Map<string, MapItem>): CollectionMap {
  const columns = { boundary: [], node: [], connection: [], pipeline: [], auditgraph: [] } as Record<Kind, MapItem[]>;
  for (const item of items.values()) columns[item.kind].push(item);
  orderColumns(columns);

  const counts: Record<Health, number> = { ok: 0, warn: 0, down: 0, blocked: 0, idle: 0 };
  for (const p of columns.pipeline) counts[p.health]++;

  // A root cause is a broken item whose own upstream is fine: fixing it is what unblocks everything below it.
  const causes: RootCause[] = [];
  for (const item of items.values()) {
    if (item.health !== 'down' || item.kind === 'boundary' || item.kind === 'auditgraph') continue;
    const below = [...downstream(item, items)];
    causes.push({
      item,
      pipelines: below.filter((k) => k.startsWith('pipeline:')).length + (item.kind === 'pipeline' ? 1 : 0),
      graphs: below.filter((k) => k.startsWith('auditgraph:')).length,
    });
  }
  causes.sort((a, b) => b.pipelines - a.pipelines || KINDS.indexOf(a.item.kind) - KINDS.indexOf(b.item.kind));
  return { items, columns, causes, counts };
}

/**
 * Orders each column to keep links short: boundaries by name, then each column by the average position of what it
 * hangs from (in any column to its left; a connection-less pipeline hangs from its boundary). Unlinked items go last.
 */
function orderColumns(columns: Record<Kind, MapItem[]>): void {
  const rank: Record<Health, number> = { down: 0, blocked: 1, warn: 2, ok: 3, idle: 4 };
  columns.boundary.sort((a, b) => a.name.localeCompare(b.name));
  const position = new Map<string, number>();
  columns.boundary.forEach((item, index) => position.set(item.key, index / Math.max(1, columns.boundary.length)));
  for (const kind of KINDS.slice(1)) {
    const pos = (item: MapItem) => {
      const ups = item.up.map((k) => position.get(k)).filter((n): n is number => n !== undefined);
      return ups.length ? ups.reduce((a, b) => a + b, 0) / ups.length : Number.MAX_SAFE_INTEGER;
    };
    columns[kind].sort((a, b) => pos(a) - pos(b) || rank[a.health] - rank[b.health] || a.name.localeCompare(b.name));
    columns[kind].forEach((item, index) => position.set(item.key, index / Math.max(1, columns[kind].length)));
  }
}

/** Every key downstream of an item. */
export function downstream(item: MapItem, items: Map<string, MapItem>): Set<string> {
  const seen = new Set<string>();
  const walk = (k: string) => {
    for (const d of items.get(k)?.down ?? []) if (!seen.has(d)) { seen.add(d); walk(d); }
  };
  walk(item.key);
  return seen;
}

/** Every key upstream of an item. */
export function upstream(item: MapItem, items: Map<string, MapItem>): Set<string> {
  const seen = new Set<string>();
  const walk = (k: string) => {
    for (const u of items.get(k)?.up ?? []) if (!seen.has(u)) { seen.add(u); walk(u); }
  };
  walk(item.key);
  return seen;
}

function worstOf(list: Health[]): Health {
  const order: Health[] = ['down', 'blocked', 'warn', 'ok', 'idle'];
  return order.find((h) => list.includes(h)) ?? 'idle';
}

function nodeHealth(status: string): Health {
  return status === 'up' ? 'ok' : status === 'degraded' ? 'warn' : status === 'down' || status === 'error' ? 'down' : 'idle';
}

function connectionHealth(status: string): Health {
  return status === 'up' ? 'ok' : status === 'degraded' ? 'warn' : status === 'down' ? 'down' : 'idle';
}

function pipelineHealth(status: string, admin: string): Health {
  if (['off', 'draft', 'deleted'].includes(admin)) return 'idle';
  return status === 'ok' ? 'ok' : status === 'warning' ? 'warn' : status === 'error' ? 'down' : 'idle';
}

function reasonText(raw: Raw, status: string): string | null {
  const reasons = [...((raw['downReason'] as unknown[]) ?? []), ...((raw['degradedReason'] as unknown[]) ?? [])].map(str).filter(Boolean);
  if (reasons.length) return reasons.join('; ');
  return status === 'down' || status === 'error' ? `Reported ${status}` : null;
}
