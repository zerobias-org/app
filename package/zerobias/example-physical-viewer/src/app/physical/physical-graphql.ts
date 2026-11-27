/*
 * The physical viewer's boundary GraphQL queries, and the adapter that turns their result into the viewer's level shape.
 *
 * Two catalog queries do the work, run by id with `boundaryExecuteQuery` (`PUT /graphql/boundaries/{boundaryId}/queries/
 * {queryId}`, body `{ parameters }`):
 *  - PhysicalLocate (`objectSourceId`) — the plans an object is drawn on;
 *  - PhysicalLevelAndDrawing (`planSourceId`) — one plan with everything on it. It takes no `fileSourceId` while its
 *    File line is commented out: the service refuses a parameter the query doesn't declare.
 * Until they are published, the same text runs raw (`boundaryExecuteRawQuery`) from the templates below, so both paths
 * return the same shape. Delete the templates once the queries are published everywhere.
 *
 * The physical schema they read:
 * - `FloorPlan.drawables(_transitive: true)` is ONE flat list of everything on the plan at any depth — no nesting.
 *   A row's parent is the last id in its `_via`; an empty `_via` means it sits directly on the plan.
 * - Link documents are read on the link's TARGET, named for the class the link comes from: rows directly on the plan
 *   carry `_Canvas_planPosition`, nested rows `_Drawable_placement` (relative to their parent), an opening's `connects`
 *   spaces `_PhysicalOpening_spaceAccess`.
 * - `Drawable.canvases(_transitive: true)` lists every plan an object is on — its own and every ancestor's — each with
 *   `_depth`; the nearest are those with the smallest `_depth`. `level` is a FloorPlan field (`... on FloorPlan`).
 * - The level template has no `File`: the drawing still comes from `PHYSICAL_FILE_QUERY`.
 * - Footprint vertices come back sorted by x / y, not in drawing order — the scene re-rings them.
 */

/** Catalog query ids (`graphqlQueryId`). */
export const PHYSICAL_LOCATE_QUERY_ID = '387e26d4-1d13-4acd-8ba2-d6931ef1a92b';
export const PHYSICAL_LEVEL_QUERY_ID = '182278e3-0c61-415c-bff3-e5e7729b5734';

/** PhysicalLocate as it stands in the catalog, for the raw fallback. `${objectSourceId}` */
export const PHYSICAL_LOCATE_TEMPLATE = `query PhysicalLocate {
  Drawable(id: "\${objectSourceId}") {
    metadata { objectId }
    canvases(_transitive: true) {
      _depth
      id name
      metadata { objectId }
      ... on FloorPlan { level }
    }
  }
}`;

/** PhysicalLevelAndDrawing as it stands in the catalog, for the raw fallback. `${planSourceId}` (its File line is commented out) */
export const PHYSICAL_LEVEL_TEMPLATE = `query PhysicalLevelAndDrawing {
    FloorPlan(id: "\${planSourceId}") {
      id name description note revision level
      extent { width depth unit }
      calibration { originX originY imageWidth imageHeight }
      metadata { objectId versionId className }
      drawables(_transitive: true) {
        _via
        id name
        extent { width depth height unit }
        footprint { kind unit radius width depth vertices { x y } }
        coverage { kind unit radius angle facing width depth vertices { x y } }
        _Canvas_planPosition { x y width height }
        _Drawable_placement { x y z yaw unit }
        metadata { objectId className }
        ... on PhysicalObject { kind mount }
        ... on PhysicalSpace { spaceType }
        ... on PhysicalOpening { entryType operation state connects { id _PhysicalOpening_spaceAccess { side hinge swing locking } } }
      }
    }
    # File(id: "\${fileSourceId}") { id name description mimeType fileVersionId metadata { objectId versionId className } }
  }`;

/** The plan's drawing File, raw (the level query does not return it). `$fileSourceId` */
export const PHYSICAL_FILE_QUERY = `query PhysicalDrawing($fileSourceId: String) {
  File(id: $fileSourceId) { id name description mimeType fileVersionId metadata { objectId versionId className } }
}`;

/**
 * A query template with its `${name}` placeholders filled. Each sits inside a GraphQL string literal, so the value is
 * escaped for one (quotes, backslashes, newlines); a placeholder with no value becomes empty.
 */
export function fillQueryTemplate(template: string, parameters: Record<string, string | null | undefined>): string {
  return template.replace(/\$\{(\w+)\}/g, (_, name: string) => JSON.stringify(String(parameters[name] ?? '')).slice(1, -1));
}

/** The t3 documents the scene reads ride on links as `zerobias_zerobias_base_schema_<doc>`. */
const T3 = 'zerobias_zerobias_base_schema_';

export interface PhysicalGraphqlNode {
  __typename?: string;
  id: string;
  metadata?: { objectId?: string; versionId?: string; className?: string };
  _via?: unknown[];
  _depth?: number;
  [field: string]: any;
}

/** A flattened record: the row's own fields merged across every time it appeared in the list. */
export interface PhysicalGraphqlRecord {
  node: PhysicalGraphqlNode;
  className: string | null;
  objectId: string | null;
}

const idOf = (value: unknown): string | null =>
  value == null ? null : typeof value === 'string' ? value : (value as { id?: string }).id ?? null;

/**
 * One record per source id from a plan's `drawables`. A row's parent is the last id in its `_via` (none: directly on
 * the plan), set as `placedIn`. Should the same object come back more than once (reached by two paths), its rows are
 * merged field by field, first non-null wins.
 */
export function flattenPhysicalLevel(plan: PhysicalGraphqlNode): Map<string, PhysicalGraphqlRecord> {
  const records = new Map<string, PhysicalGraphqlRecord>();
  for (const row of plan?.['drawables'] ?? []) {
    if (!row?.id) {
      continue;
    }
    let record = records.get(row.id);
    if (!record) {
      record = { node: { id: row.id }, className: null, objectId: null };
      records.set(row.id, record);
    }
    for (const [field, value] of Object.entries(row)) {
      if (field !== '_via' && value != null && record.node[field] == null) {
        record.node[field] = value;
      }
    }
    const via: unknown[] = Array.isArray(row._via) ? row._via : [];
    const parentId = idOf(via[via.length - 1]);
    if (parentId && record.node['placedIn'] == null) {
      record.node['placedIn'] = { id: parentId };
    }
    record.className ??= row.metadata?.className ?? row.__typename ?? null;
    record.objectId ??= row.metadata?.objectId ?? null;
  }
  return records;
}

/**
 * A flattened row as the source record the scene reads: links as `{ id, <T3 doc> }` like the collected object data
 * (`placedIn` + placement, `plans` + planPosition, `connects` + spaceAccess), GraphQL bookkeeping dropped.
 */
export function toPhysicalSourceRecord(node: PhysicalGraphqlNode, planSourceId: string): any {
  const {
    __typename, metadata, _via, _depth, placedIn, connects,
    _Drawable_placement: placement, _Canvas_planPosition: planPosition,
    ...fields
  } = node;
  const record: any = { ...fields };
  if (placedIn?.id) {
    record.placedIn = placement ? { id: placedIn.id, [T3 + 'placement']: placement } : { id: placedIn.id };
  }
  if (planPosition) {
    record.plans = [{ id: planSourceId, [T3 + 'planPosition']: planPosition }];
  }
  if (connects?.length) {
    record.connects = connects.map((space: any) => (space._PhysicalOpening_spaceAccess
      ? { id: space.id, [T3 + 'spaceAccess']: space._PhysicalOpening_spaceAccess }
      : { id: space.id }));
  }
  return record;
}

/** A floor plan an object is on. */
export interface PhysicalPlanRef {
  id: string;
  objectId: string | null;
  name: string | null;
  level: string | null;
}

/**
 * The floor plans a located object is on: the nearest ones — the `canvases` with the smallest `_depth` (its own plans
 * when it is drawn on one, else its nearest ancestor's). A space spanning floors — a stairwell, a lift shaft — is on
 * several; anything inside it is on all of them. Empty when it is on no plan.
 */
export function plansFromLocate(located: PhysicalGraphqlNode): PhysicalPlanRef[] {
  const canvases: any[] = (located?.['canvases'] ?? []).filter((canvas: any) => canvas?.id);
  if (canvases.length === 0) {
    return [];
  }
  const depthOf = (canvas: any) => (typeof canvas._depth === 'number' ? canvas._depth : 0);
  const nearest = Math.min(...canvases.map(depthOf));
  const unique = new Map<string, PhysicalPlanRef>();
  for (const canvas of canvases.filter((c) => depthOf(c) === nearest)) {
    if (!unique.has(canvas.id)) {
      unique.set(canvas.id, { id: canvas.id, objectId: canvas.metadata?.objectId ?? null, name: canvas.name ?? null, level: canvas.level ?? null });
    }
  }
  return [...unique.values()];
}
