import { Injectable, inject } from '@angular/core';
import { ConditionOperation } from '@zerobias-com/portal-sdk';
import { NavigationService, ZerobiasClientApiService } from '@zerobias-com/zerobias-angular-client';
import { ZerobiasClientOrgId } from '@zerobias-com/zerobias-client';

import {
  PHYSICAL_FILE_QUERY,
  PHYSICAL_LEVEL_QUERY_ID,
  PHYSICAL_LEVEL_TEMPLATE,
  type PhysicalGraphqlNode,
  fillQueryTemplate,
  flattenPhysicalLevel,
  toPhysicalSourceRecord,
} from './physical-graphql';
import type { PhysicalSceneLevel } from './physical-scene';

/** The physical kinds the viewer draws, most specific first (a SecurityDevice is also a PhysicalAsset). */
export type PhysicalKind = 'FloorPlan' | 'PhysicalSpace' | 'PhysicalOpening' | 'SecurityDevice' | 'PhysicalAsset' | 'PhysicalObject';
const KIND_ORDER: PhysicalKind[] = ['FloorPlan', 'PhysicalSpace', 'PhysicalOpening', 'SecurityDevice', 'PhysicalAsset', 'PhysicalObject'];

/** A floor plan in a boundary, for the plan list. */
export interface PhysicalPlanSummary {
  /** Source id (e.g. `plan-a/floorplan`) — what the level query filters on. */
  id: string;
  name: string | null;
  level: string | null;
  revision: string | null;
  extent: { width?: number; depth?: number; unit?: string } | null;
  /** AuditGraph object id. */
  objectId: string | null;
  versionId: string | null;
}

/** A floor plan anywhere in the org, for the tiles page: the plan plus the boundary it lives in. */
export interface PhysicalPlanTile extends PhysicalPlanSummary {
  boundaryId: string;
  boundaryName: string;
}

/** A boundary and its floor plans (none when it has no FloorPlan class or no plans). */
export interface PhysicalBoundaryPlans {
  boundaryId: string;
  boundaryName: string;
  plans: PhysicalPlanTile[];
}

/** One loaded level, in the shape the scene reads, plus the AuditGraph object behind each source record. */
export interface PhysicalView {
  level: PhysicalSceneLevel & { File: any[] };
  /** Source id → { id: AuditGraph object id, type: class name, name, data }. */
  objects: Record<string, { id: string | null; type: string | null; name: string | null; data: any }>;
  planId: string;
  /** The drawing image URL (file-service raw bytes), or null when the plan has no drawing. */
  drawingUrl: string | null;
}

const FLOOR_PLANS_QUERY = `query PhysicalFloorPlans {
  FloorPlan { id name level revision extent { width depth unit } metadata { objectId versionId } }
}`;

/** Every plan with what is drawn directly on it: two plans that share a drawable (e.g. a stair) are floors of one place. */
const LINKED_PLANS_QUERY = `query PhysicalLinkedPlans {
  FloorPlan { id name level metadata { objectId versionId } drawables { id } }
}`;

/** An open alert in the boundary, with the AuditGraph objects it is about (alert subjects of type object). */
export interface PhysicalAlert {
  id: string;
  /** The boundary it was raised in (its controls' crosswalk is read against this boundary's standards). */
  boundaryId: string;
  title: string;
  severity: string;
  remediation: string | null;
  alertType: string | null;
  /** AuditGraph object ids of its subjects (the viewer maps them to the plan's records). */
  objectIds: string[];
  /** The alert bot that raised it, and the controls (standard elements) that bot is tied to. */
  botName: string | null;
  controls: PhysicalAlertControl[];
  /** Links into the platform UI: the alert in Boundary Manager, its bot in Governance. */
  alertLink: PhysicalLink | null;
  botLink: PhysicalLink | null;
}

/** A control an alert bot is tied to: a standard element. */
export interface PhysicalAlertControl {
  id: string;
  /** The element's standard (the crosswalk is looked up by standard + element); null when the bot didn't say. */
  standardId: string | null;
  /** What to show: an SCF-style code ("PES-12"), else the element's name. */
  label: string;
  name: string;
  standard: string;
  /** The element's page (the portal resolves the resource); null without an id. */
  link: PhysicalLink | null;
}

/** A standard element a control maps to through a catalog crosswalk. */
export interface PhysicalCrosswalkMapping {
  id: string;
  /** What to show: the element's code when it reads like one, else its name. */
  label: string;
  name: string;
  standard: string;
  /** The crosswalk's relationship (e.g. equal, subset), as the catalog names it. */
  relationship: string | null;
  link: PhysicalLink;
}

/**
 * A link out of the viewer: its `href` (hover, middle-click, copy link) and where the client's NavigationService takes
 * a plain click: a route in another app, or a resource the portal resolves to its page.
 */
export type PhysicalLink =
  | { href: string; crossApp: string; path: string[] }
  | { href: string; resourceId: string };

/**
 * An element's display label: its code when it reads like one (SCF pes-12 → PES-12, PCI 9.2.1, ISO A.7.4, NIST AC-2(1)),
 * else its name (a machine id like HIPAA's `__164_310_a__1_` is no label).
 */
export function controlLabel(code: string | null | undefined, name: string | null | undefined): string {
  const c = (code ?? '').trim();
  if (/^[a-z]{2,5}-\d+(-\d+)?$/i.test(c)) {
    return c.toUpperCase();
  }
  if (/^[a-z0-9][a-z0-9.\-()]{0,15}$/i.test(c) && /\d/.test(c)) {
    return c;
  }
  return (name ?? c).replace(/^Standard:\s*/i, '');
}

/** One floor of a set of linked plans, for the floor switcher. */
export interface PhysicalLinkedPlan {
  /** Source id (e.g. `residence/level-1`). */
  id: string;
  name: string | null;
  level: string | null;
  objectId: string | null;
  /** Short name for the switcher: the level, else the name without the part every floor's name shares. */
  label: string;
}

/** A plan as the grouping reads it: what is drawn directly on it, and its drawing file's source id. */
export interface PhysicalPlanLinks {
  id: string;
  name: string | null;
  level: string | null;
  objectId: string | null;
  drawables: string[];
  file: string | null;
}

/**
 * The floors linked to one plan: plans are linked when they share a drawable (one space drawn on both, such as a stair
 * through two storeys) or the same drawing file (several levels on one sheet), and the links chain (1–2 and 2–3 make
 * one building of three). Copies of a plan collected by several pipelines (same source id) count once: the current
 * plan's own copy, else the first. Sorted by level (numerically when the levels are numbers), then source id.
 * Empty when the plan has no other floor.
 */
export function groupLinkedPlans(plans: PhysicalPlanLinks[], planSourceId: string, planObjectId: string | null = null): PhysicalLinkedPlan[] {
  const parent = plans.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const firstBy = new Map<string, number>();
  plans.forEach((plan, i) => {
    const keys = [...plan.drawables.map((d) => `d:${d}`), ...(plan.file ? [`f:${plan.file}`] : []), `p:${plan.id}`];
    for (const key of keys) {
      const j = firstBy.get(key);
      if (j == null) {
        firstBy.set(key, i);
      } else {
        parent[find(i)] = find(j);
      }
    }
  });
  const exact = plans.findIndex((p) => p.id === planSourceId && (!planObjectId || p.objectId === planObjectId));
  const at = exact >= 0 ? exact : plans.findIndex((p) => p.id === planSourceId);
  if (at < 0) {
    return [];
  }
  const root = find(at);
  const bySource = new Map<string, PhysicalPlanLinks>();
  plans.forEach((plan, i) => {
    if (find(i) === root && (!bySource.has(plan.id) || i === at)) {
      bySource.set(plan.id, plan);
    }
  });
  if (bySource.size < 2) {
    return [];
  }
  const floors = [...bySource.values()].sort((a, b) =>
    (a.level ?? '').localeCompare(b.level ?? '', undefined, { numeric: true }) || a.id.localeCompare(b.id));
  const names = floors.map((f) => f.name ?? f.id);
  // The words every floor's name starts with ("RESIDENCE - PLAN F - "), cut back to a whole word.
  const shared = names.reduce((prefix, name) => {
    let k = 0;
    while (k < prefix.length && k < name.length && prefix[k] === name[k]) {
      k++;
    }
    return prefix.slice(0, k);
  });
  const common = shared.slice(0, shared.lastIndexOf(' ') + 1);
  return floors.map((f, i) => {
    const short = names[i].slice(common.length).replace(/^[\s\-–—:|/]+/, '').trim();
    return {
      id: f.id, name: f.name, level: f.level, objectId: f.objectId,
      label: f.level != null && f.level !== '' ? `Level ${f.level}` : short || names[i],
    };
  });
}

const linkId = (link: unknown): string | null =>
  link == null ? null : typeof link === 'string' ? link : (link as { id?: string }).id ?? null;

/**
 * Physical data from a boundary's AuditGraph, through the boundary GraphQL — the same queries and reshaping as the
 * portal's physical viewer (physical-graphql.ts), on the v2 client.
 *
 *   floor plans:  FloorPlan { … }                       (the plan list, raw)
 *   one level:    PhysicalLevelAndDrawing catalog query  (by id; its template runs raw until it's published)
 *   drawing:      File(id), raw                          (the level query doesn't return it; the id comes from the
 *                                                         caller or the plan's object data)
 *   kinds:        platform ClassApi.getClass → `extensions` (the full ancestor chain), cached per class
 *
 * Fallback — the object search, as in the portal: when GraphQL fails, has no such plan, or returns the plan with no
 * `drawables` (objects collected without the new physical links), one boundary object search each for FloorPlan and
 * Drawable (with full `data`), then the level is assembled locally from each object's own `plans` / `placedIn` /
 * `connects` links, and the drawing is a File search by source id.
 */
@Injectable({ providedIn: 'root' })
export class PhysicalDataService {
  private readonly clientApi = inject(ZerobiasClientApiService);
  /** Links out of the viewer: their hrefs (the portal's URLs, standalone or in its iframe). */
  private readonly nav = inject(NavigationService);
  /** The org the client sends as `dana-org-id`: the drawing URL carries it too. */
  private readonly orgId = inject(ZerobiasClientOrgId);
  /** The last list of every boundary's floor plans (see locatePlan). */
  private boundaryPlans: Promise<PhysicalBoundaryPlans[]> | null = null;
  private readonly kindCache = new Map<string, Promise<PhysicalKind | null>>();
  private readonly drawingCache = new Map<string, Promise<string | null>>();
  /** Catalog queries that failed by id this session (not published yet): they go straight to their template. */
  private readonly unpublishedQueries = new Set<string>();
  private readonly classIdCache = new Map<string, Promise<string | null>>();
  private readonly planFileCache = new Map<string, Promise<string | null>>();
  private readonly adoptedStandardsCache = new Map<string, Promise<string[] | null>>();
  private readonly crosswalkCache = new Map<string, Promise<PhysicalCrosswalkMapping[]>>();

  /**
   * Every boundary in the org with its floor plans: the boundaries, then each boundary's floor plans (one small GraphQL
   * query each, in parallel). A boundary whose schema has no FloorPlan class errors, and counts as none.
   * (`ClassApi.getClassObjects('FloorPlan')` would be one call for the plans, but it 500s on CI — a GROUP BY bug — as of
   * 2026-10-16 — and it wouldn't list the boundaries without plans.)
   */
  listBoundaryFloorPlans(): Promise<PhysicalBoundaryPlans[]> {
    this.boundaryPlans = this.loadBoundaryFloorPlans();
    this.boundaryPlans.catch(() => (this.boundaryPlans = null));
    return this.boundaryPlans;
  }

  /**
   * The floor plan with this AuditGraph object id, with its boundary, or null when no boundary has it. A plan URL
   * carries only the plan, so this is how its page finds the boundary. It reads the last list of plans (the tiles
   * page's, when the plan was opened from there) and loads the list again once when the plan isn't in it.
   */
  async locatePlan(objectId: string): Promise<PhysicalPlanTile | null> {
    const find = (boundaries: PhysicalBoundaryPlans[]) =>
      boundaries.flatMap((b) => b.plans).find((plan) => plan.objectId === objectId) ?? null;
    if (this.boundaryPlans) {
      const cached = find(await this.boundaryPlans.catch(() => []));
      if (cached) {
        return cached;
      }
    }
    return find(await this.listBoundaryFloorPlans());
  }

  private async loadBoundaryFloorPlans(): Promise<PhysicalBoundaryPlans[]> {
    const boundaries: { id: string; name: string }[] = [];
    for (let page = 1; ; page++) {
      const result: any = await this.api().platformClient.getBoundaryApi().listBoundaries(page, 100);
      const items: any[] = result?.items ?? [];
      boundaries.push(...items.map((b) => ({ id: b.id.toString(), name: b.name ?? '' })));
      if (items.length < 100) {
        break;
      }
    }
    return Promise.all(boundaries.map(async (boundary) => {
      const plans = await this.listFloorPlans(boundary.id).catch(() => [] as PhysicalPlanSummary[]);
      return {
        boundaryId: boundary.id,
        boundaryName: boundary.name,
        plans: plans
          .map((plan) => ({ ...plan, boundaryId: boundary.id, boundaryName: boundary.name }))
          .sort((a, b) => (a.name ?? a.id).localeCompare(b.name ?? b.id)),
      };
    }));
  }

  /**
   * A floor plan's drawing as an image URL (cached), or null when it has none: the plan's object data `file` (GraphQL's
   * FloorPlan has no `file` field), then `File(id)` for its file version.
   */
  drawingUrl(boundaryId: string, plan: Pick<PhysicalPlanSummary, 'id' | 'versionId'>): Promise<string | null> {
    const key = `${boundaryId}|${plan.id}`;
    if (!this.drawingCache.has(key)) {
      this.drawingCache.set(key, (async () => {
        if (!plan.versionId) {
          return null;
        }
        const version: any = await this.api().platformClient.getObjectApi()
          .getVersionByObjectIdOrVersionId(this.api().toUUID(plan.versionId));
        const fileSourceId = linkId(version?.data?.file);
        if (!fileSourceId) {
          return null;
        }
        const files = (await this.graphql(boundaryId, PHYSICAL_FILE_QUERY, { fileSourceId }))['File'] ?? [];
        return this.fileUrl(files[0]?.['fileVersionId']);
      })().catch(() => null));
    }
    return this.drawingCache.get(key)!;
  }

  /** The boundary's floor plans (one small query; the drawing is resolved when a plan is opened). */
  async listFloorPlans(boundaryId: string): Promise<PhysicalPlanSummary[]> {
    const plans = (await this.graphql(boundaryId, FLOOR_PLANS_QUERY, {}))['FloorPlan'] ?? [];
    return plans.map((plan) => ({
      id: plan.id,
      name: plan['name'] ?? null,
      level: plan['level'] ?? null,
      revision: plan['revision'] ?? null,
      extent: plan['extent'] ?? null,
      objectId: plan.metadata?.objectId ?? null,
      versionId: plan.metadata?.versionId ?? null,
    }));
  }

  /**
   * The floors linked to a plan (see `groupLinkedPlans`), for the floor switcher; empty when it stands alone. One
   * query for every plan and what is drawn directly on it, plus each plan's drawing file (its object data, cached).
   * Never throws: a boundary that can't answer just gets no switcher.
   */
  async linkedPlans(boundaryId: string, planSourceId: string, planObjectId: string | null = null): Promise<PhysicalLinkedPlan[]> {
    try {
      const nodes = (await this.graphql(boundaryId, LINKED_PLANS_QUERY, {}))['FloorPlan'] ?? [];
      const plans = await Promise.all(nodes.map(async (node): Promise<PhysicalPlanLinks> => ({
        id: node.id,
        name: node['name'] ?? null,
        level: node['level'] != null ? String(node['level']) : null,
        objectId: node.metadata?.objectId ?? null,
        drawables: ((node['drawables'] ?? []) as { id?: string }[]).map((d) => d.id).filter((id): id is string => !!id),
        file: await this.planFile(node.metadata?.versionId ?? null),
      })));
      return groupLinkedPlans(plans, planSourceId, planObjectId);
    } catch (error) {
      console.warn('[physical] could not work out the linked floors', error);
      return [];
    }
  }

  /**
   * The boundary's open alerts and the objects each is about: one list call, whose alerts carry their subjects (an
   * object subject's `objectId` is the AuditGraph object id the plan records already have). Empty on any failure — the
   * alerts theme then just shows nothing alerted.
   */
  async loadAlerts(boundaryId: string): Promise<PhysicalAlert[]> {
    const out: PhysicalAlert[] = [];
    const bots = await this.loadAlertBots(boundaryId);
    try {
      for (let page = 1; page <= 20; page++) {
        const result: any = await this.api().platformClient.getBoundaryApi().listBoundaryAlerts(this.api().toUUID(boundaryId), page, 100);
        const items: any[] = result?.items ?? [];
        for (const a of items) {
          const objectIds = ((a.subjects ?? []) as any[]).map((s) => s.objectId?.toString()).filter((id): id is string => !!id);
          if (objectIds.length) {
            out.push({
              id: a.id?.toString(), boundaryId, title: a.title ?? a.name ?? '', severity: a.severity?.toString() ?? 'Medium',
              remediation: a.remediation ?? null, alertType: a.alertType?.toString() ?? null, objectIds,
              botName: bots.get(a.triggerId?.toString())?.name ?? null,
              controls: bots.get(a.triggerId?.toString())?.controls ?? [],
              alertLink: a.id ? this.appLink('boundary-manager-app', ['boundaries', boundaryId, 'alerts', a.id.toString()]) : null,
              botLink: bots.get(a.triggerId?.toString())?.link ?? null,
            });
          }
        }
        if (items.length < 100) {
          break;
        }
      }
    } catch (error) {
      console.warn('[physical] could not load the boundary alerts', error);
    }
    return out;
  }

  /** The boundary's alert bots by trigger id (an alert's `triggerId`): name and controls. Empty on failure. */
  private async loadAlertBots(boundaryId: string): Promise<Map<string, { name: string; controls: PhysicalAlertControl[]; link: PhysicalLink }>> {
    const out = new Map<string, { name: string; controls: PhysicalAlertControl[]; link: PhysicalLink }>();
    try {
      for (let page = 1; page <= 10; page++) {
        const result: any = await this.api().platformClient.getBoundaryApi().listAlertBots(this.api().toUUID(boundaryId), page, 100);
        const items: any[] = result?.items ?? [];
        for (const bot of items) {
          if (!bot.triggerId) {
            continue;
          }
          out.set(bot.triggerId.toString(), {
            name: bot.name ?? bot.alertBot?.name ?? '',
            link: this.appLink('governance-app', ['boundaries', boundaryId, 'alert-bots', bot.id.toString(), 'overview']),
            controls: ((bot.elements ?? []) as any[]).map((e) => ({
              id: e.id?.toString(), standardId: e.standardId?.toString() ?? null, label: controlLabel(e.code, e.name),
              name: e.name ?? '', standard: e.standardName ?? '',
              link: e.id ? this.resourceLink(e.id.toString()) : null,
            })),
          });
        }
        if (items.length < 100) {
          break;
        }
      }
    } catch (error) {
      console.warn('[physical] could not load the boundary alert bots', error);
    }
    return out;
  }

  /**
   * The standards a boundary has adopted (its standard baselines), cached per boundary. Null when it has none, or when
   * the lookup failed (then it is tried again next time).
   */
  adoptedStandards(boundaryId: string): Promise<string[] | null> {
    let cached = this.adoptedStandardsCache.get(boundaryId);
    if (!cached) {
      cached = (async () => {
        const ids = new Set<string>();
        for (let page = 1; page <= 10; page++) {
          const result: any = await this.api().platformClient.getBoundaryApi().listStandardBaselines(this.api().toUUID(boundaryId), page, 100);
          const items: any[] = result?.items ?? [];
          items.forEach((baseline) => baseline.standardId && ids.add(baseline.standardId.toString()));
          if (items.length < 100) {
            break;
          }
        }
        return ids.size ? [...ids] : null;
      })().catch((error) => {
        console.warn('[physical] could not load the boundary standards', error);
        this.adoptedStandardsCache.delete(boundaryId);
        return null;
      });
      this.adoptedStandardsCache.set(boundaryId, cached);
    }
    return cached;
  }

  /**
   * What a control maps to through the catalog's crosswalks: its direct mappings (depth 1) into the standards the
   * boundary has adopted, or into every standard when it has adopted none. Catalog data about the control, nothing
   * read off the plan. Cached per boundary + element; empty when there are none, or on failure (tried again next time).
   */
  crosswalk(boundaryId: string, control: PhysicalAlertControl): Promise<PhysicalCrosswalkMapping[]> {
    if (!control.id || !control.standardId) {
      return Promise.resolve([]);
    }
    const key = `${boundaryId}|${control.id}`;
    let cached = this.crosswalkCache.get(key);
    if (!cached) {
      cached = (async () => {
        const adopted = await this.adoptedStandards(boundaryId);
        const standards = adopted?.filter((id) => id !== control.standardId) ?? null;
        if (standards && !standards.length) {
          return [];   // the boundary adopted only the control's own standard
        }
        const result: any = await this.api().portalClient.getStandardApi().searchElementCrosswalkElements(
          this.api().toUUID(control.standardId!), this.api().toUUID(control.id),
          { depth: 1, ...(standards ? { standards: standards.map((id) => this.api().toUUID(id)) } : {}) } as any, 1, 100);
        const seen = new Set<string>();
        const out: PhysicalCrosswalkMapping[] = [];
        for (const e of (result?.items ?? []) as any[]) {
          const id = e.id?.toString();
          if (!id || seen.has(id) || e.standardId?.toString() === control.standardId) {
            continue;
          }
          seen.add(id);
          out.push({
            id, label: controlLabel(e.code, e.name), name: e.name ?? '', standard: e.standardName ?? e.standard?.name ?? '',
            relationship: e.relationshipType?.toString() ?? null, link: this.resourceLink(id),
          });
        }
        return out.sort((a, b) => a.standard.localeCompare(b.standard) || a.label.localeCompare(b.label, undefined, { numeric: true }));
      })().catch((error) => {
        console.warn('[physical] could not load the crosswalk of', control.label, error);
        this.crosswalkCache.delete(key);
        return [];
      });
      this.crosswalkCache.set(key, cached);
    }
    return cached;
  }

  /** A plan's drawing file source id, from its object data (cached per version). */
  private planFile(versionId: string | null): Promise<string | null> {
    if (!versionId) {
      return Promise.resolve(null);
    }
    if (!this.planFileCache.has(versionId)) {
      this.planFileCache.set(versionId, this.api().platformClient.getObjectApi()
        .getVersionByObjectIdOrVersionId(this.api().toUUID(versionId))
        .then((version: any) => linkId(version?.data?.file))
        .catch(() => null));
    }
    return this.planFileCache.get(versionId)!;
  }

  /**
   * Load one floor plan and everything on it, ready for the scene: through GraphQL, else the object search (see the
   * class comment). `fileId` is the drawing's source id when the caller already knows it; otherwise it's read from the
   * plan's object data. `planObjectId` picks the plan when several objects share its source id (one per pipeline that
   * collected it).
   */
  async loadLevel(boundaryId: string, planSourceId: string, fileId: string | null = null, planObjectId: string | null = null): Promise<PhysicalView | null> {
    try {
      const view = await this.loadLevelByGraphql(boundaryId, planSourceId, fileId, planObjectId);
      if (view) {
        return view;
      }
    } catch (error) {
      console.warn('[physical] GraphQL load failed, falling back to object search', error);
    }
    return this.loadLevelBySearch(boundaryId, planSourceId, planObjectId);
  }

  /** The GraphQL path; null when it can't place anything on the plan (no such plan, or nothing drawn on it). */
  private async loadLevelByGraphql(boundaryId: string, planSourceId: string, fileId: string | null, planObjectId: string | null): Promise<PhysicalView | null> {
    const started = performance.now();
    // The drawing alongside the plan when its id is known (the level query doesn't return the File). Only
    // `planSourceId` goes to the level query: it declares no `fileSourceId`, and an undeclared parameter is a 400.
    const knownFiles = fileId
      ? this.graphql(boundaryId, PHYSICAL_FILE_QUERY, { fileSourceId: fileId }).then((d) => d['File'] ?? [])
      : Promise.resolve<PhysicalGraphqlNode[]>([]);
    const data = await this.queryData(boundaryId, PHYSICAL_LEVEL_QUERY_ID, PHYSICAL_LEVEL_TEMPLATE, { planSourceId });
    const planNodes = data['FloorPlan'] ?? [];
    const planNode = planNodes.find((p) => planObjectId && p.metadata?.objectId === planObjectId) ?? planNodes[0];
    if (!planNode || !(planNode['drawables'] ?? []).length) {
      console.info('[physical] GraphQL has nothing drawn on this plan; using the object search');
      return null;
    }

    const level: PhysicalView['level'] = {
      FloorPlan: [], PhysicalSpace: [], PhysicalOpening: [], PhysicalAsset: [], PhysicalObject: [], SecurityDevice: [], File: [],
    };
    const objects: PhysicalView['objects'] = {};
    const records = [...flattenPhysicalLevel(planNode).values()];
    const kinds = await Promise.all(records.map((r) => this.kindOf(r.className)));
    records.forEach((r, i) => {
      const kind = kinds[i];
      if (!kind || kind === 'FloorPlan') {
        return;
      }
      const record = toPhysicalSourceRecord(r.node, planNode.id);
      (level[kind] as any[]).push(record);
      objects[record.id] = { id: r.objectId, type: r.className, name: record.name ?? null, data: record };
    });
    const plan = {
      id: planNode.id, name: planNode['name'], description: planNode['description'], note: planNode['note'],
      revision: planNode['revision'], level: planNode['level'], extent: planNode['extent'], calibration: planNode['calibration'],
      spaces: level.PhysicalSpace.filter((space) => space.plans?.length).map((space) => ({ ...space.plans[0], id: space.id })),
    } as any;
    level.FloorPlan.push(plan);
    objects[planNode.id] = { id: planNode.metadata?.objectId ?? null, type: planNode.metadata?.className ?? null, name: plan.name, data: plan };

    // The drawing: fetched alongside when its id was known, else from the plan's object data, then a File query.
    let fileSourceId = fileId;
    let files: PhysicalGraphqlNode[] = await knownFiles;
    if (!fileSourceId && planNode.metadata?.versionId) {
      const version: any = await this.api().platformClient.getObjectApi()
        .getVersionByObjectIdOrVersionId(this.api().toUUID(planNode.metadata.versionId));
      fileSourceId = linkId(version?.data?.file);
      files = fileSourceId ? (await this.graphql(boundaryId, PHYSICAL_FILE_QUERY, { fileSourceId }))['File'] ?? [] : [];
    }
    let drawingUrl: string | null = null;
    if (fileSourceId) {
      plan.file = fileSourceId;
      for (const file of files) {
        const { metadata, ...fileData } = file;
        level.File.push(fileData);
        objects[fileData.id] = { id: metadata?.objectId ?? null, type: metadata?.className ?? null, name: fileData['name'] ?? null, data: fileData };
      }
      drawingUrl = this.fileUrl(level.File[0]?.fileVersionId);
    }

    console.log('[physical] level loaded (graphql)', {
      plan: plan.name, ms: Math.round(performance.now() - started),
      counts: Object.fromEntries(Object.entries(level).map(([k, v]) => [k, v.length])),
    });
    return { level, objects, planId: planNode.id, drawingUrl };
  }

  /** The object-search path (as in the portal): the level assembled from each object's own links. */
  private async loadLevelBySearch(boundaryId: string, planSourceId: string, planObjectId: string | null): Promise<PhysicalView | null> {
    const started = performance.now();
    const [plans, physical] = await Promise.all([
      this.searchAll(boundaryId, 'FloorPlan'),
      // `Drawable`, not PhysicalObject: in the physical schema PhysicalSpace and PhysicalOpening extend Drawable only.
      this.searchAll(boundaryId, 'Drawable'),
    ]);
    const plan = plans.find((o) => planObjectId && o.id?.toString() === planObjectId)
      ?? plans.find((o) => o.data?.id === planSourceId);
    if (!plan) {
      console.warn('[physical] no FloorPlan found for', planSourceId);
      return null;
    }

    // One object per source id: a boundary several pipelines collected into holds a copy of each per pipeline.
    const bySource = new Map<string, any>();
    for (const o of physical) {
      const sourceId = o.data?.id;
      if (sourceId && !bySource.has(sourceId)) {
        bySource.set(sourceId, o);
      }
    }
    const unique = [...bySource.values()];

    // Spaces on the plan, then everything placed in them (any depth), then openings that connect to them.
    const included = new Set<string>([planSourceId]);
    for (const o of unique) {
      if ((o.data?.plans ?? []).some((l: unknown) => linkId(l) === planSourceId)) {
        included.add(o.data.id);
      }
    }
    let grew = true;
    while (grew) {
      grew = false;
      for (const o of unique) {
        const id = o.data?.id;
        if (!id || included.has(id)) {
          continue;
        }
        const parent = linkId(o.data?.placedIn);
        const connects = (o.data?.connects ?? []).map(linkId);
        if ((parent && included.has(parent)) || connects.some((c: string | null) => c && included.has(c))) {
          included.add(id);
          grew = true;
        }
      }
    }

    const level: PhysicalView['level'] = {
      FloorPlan: [], PhysicalSpace: [], PhysicalOpening: [], PhysicalAsset: [], PhysicalObject: [], SecurityDevice: [], File: [],
    };
    const objects: PhysicalView['objects'] = {};
    const members = unique.filter((o) => included.has(o.data?.id));
    const kinds = await Promise.all(members.map((o) => this.kindOf(o.type)));
    members.forEach((o, i) => {
      const kind = kinds[i];
      if (kind && kind !== 'FloorPlan') {
        (level[kind] as any[]).push(o.data);
        objects[o.data.id] = { id: o.id?.toString() ?? null, type: o.type ?? null, name: o.data?.name ?? o.name ?? null, data: o.data };
      }
    });

    // The plan's own `spaces` (with planPosition) is not in its data — rebuild it from each space's `plans` link.
    const planRecord: any = { ...plan.data, spaces: [] as any[] };
    for (const space of level.PhysicalSpace) {
      const entry = (space.plans ?? []).find((l: unknown) => linkId(l) === planSourceId);
      if (entry) {
        planRecord.spaces.push(typeof entry === 'string' ? { id: space.id } : { ...entry, id: space.id });
      }
    }
    level.FloorPlan.push(planRecord);
    objects[planSourceId] = { id: plan.id?.toString() ?? null, type: plan.type ?? null, name: planRecord.name ?? null, data: planRecord };

    // The drawing: matched by source id (the FloorPlan → File link does not resolve in the AuditGraph).
    let drawingUrl: string | null = null;
    const fileSourceId = linkId(plan.data?.file);
    if (fileSourceId) {
      const files = await this.searchAll(boundaryId, 'File', [{ property: 'id', operation: ConditionOperation.Equals, value: fileSourceId }]);
      const file = files[0];
      if (file?.data) {
        level.File.push(file.data);
        objects[file.data.id] = { id: file.id?.toString() ?? null, type: file.type ?? null, name: file.data.name ?? null, data: file.data };
        drawingUrl = this.fileUrl(file.data.fileVersionId);
      }
    }

    console.log('[physical] level loaded (search)', {
      plan: planRecord.name, ms: Math.round(performance.now() - started),
      counts: Object.fromEntries(Object.entries(level).map(([k, v]) => [k, v.length])),
    });
    return { level, objects, planId: planSourceId, drawingUrl };
  }

  /** Every object of a class (or interface) in the boundary, all pages; [] when the boundary has no such class. */
  private async searchAll(boundaryId: string, className: string, conditions: any[] = []): Promise<any[]> {
    const classId = await this.classIdOf(className);
    if (!classId) {
      return [];
    }
    const out: any[] = [];
    const pageSize = 250;
    for (let page = 1; page < 40; page++) {
      const results: any = await this.api().portalClient.getAuditgraphApi().boundaryObjectSearchByClass(
        this.api().toUUID(boundaryId), this.api().toUUID(classId), { conditions } as any, page, pageSize);
      const items: any[] = results?.items ?? [];
      out.push(...items.map((r) => r.object));
      if (items.length < pageSize) {
        break;
      }
    }
    return out;
  }

  /** A class's catalog id (cached), for the object search. */
  private classIdOf(className: string): Promise<string | null> {
    if (!this.classIdCache.has(className)) {
      this.classIdCache.set(className, this.api().platformClient.getClassApi().getClass(className)
        .then((details) => details?.classInfo?.id?.toString() ?? null)
        .catch(() => null));
    }
    return this.classIdCache.get(className)!;
  }

  /** An AuditGraph object's latest version (its full `data`, metadata and tags); null when it can't be read. */
  async loadObjectVersion(objectId: string): Promise<any> {
    try {
      return await this.api().platformClient.getObjectApi().getVersionByObjectIdOrVersionId(this.api().toUUID(objectId));
    } catch (error) {
      console.warn('[physical] failed to load object version', error);
      return null;
    }
  }

  /** The physical kind of an AuditGraph class, from its full ancestor chain; null when it isn't physical. */
  kindOf(className: string | null | undefined): Promise<PhysicalKind | null> {
    if (!className) {
      return Promise.resolve(null);
    }
    if (!this.kindCache.has(className)) {
      this.kindCache.set(className, this.api().platformClient.getClassApi().getClass(className)
        .then((details) => {
          const lineage = [className, ...(details?.extensions ?? [])];
          return KIND_ORDER.find((kind) => lineage.includes(kind)) ?? null;
        })
        .catch(() => null));
    }
    return this.kindCache.get(className)!;
  }

  /**
   * A file version's raw bytes. Same origin as the app: the platform session cookie (deployed) or the dev proxy's API
   * key (local) authenticates it. An `<img>` can't send the `dana-org-id` header the client puts on its own calls, so
   * the current org rides as a query parameter — without it the file service reads the file in the caller's default
   * org (an API key's own) and answers 404 for a file in any other.
   */
  private fileUrl(fileVersionId: string | null | undefined): string | null {
    if (!fileVersionId) {
      return null;
    }
    const url = new URL(`/api/file-service/files/${fileVersionId}/raw`, location.origin);
    const orgId = this.orgId.getCurrentOrgId();
    if (orgId) {
      url.searchParams.set('dana-org-id', orgId);
    }
    return url.toString();
  }

  /** The client (initialized by the APP_INITIALIZER before any page renders). */
  private api(): ZerobiasClientApiService {
    return this.clientApi;
  }

  /** A route in another app of the platform UI. */
  private appLink(crossApp: string, path: string[]): PhysicalLink {
    return { href: this.nav.appUrl(path, { crossApp }), crossApp, path };
  }

  /** A resource's page, which the portal works out from its id. */
  private resourceLink(resourceId: string): PhysicalLink {
    return { href: this.nav.resourceUrl(resourceId), resourceId };
  }

  /**
   * A catalog query by id with its parameters; its `data`. One that fails by id (not published yet) runs raw from
   * `template` instead — the same text, so the same shape — and keeps doing so for the session.
   */
  private async queryData(boundaryId: string, queryId: string, template: string, parameters: Record<string, string>): Promise<Record<string, PhysicalGraphqlNode[]>> {
    if (!this.unpublishedQueries.has(queryId)) {
      try {
        const result: any = await this.api().graphqlClient.getBoundaryApi().boundaryExecuteQuery(
          this.api().toUUID(boundaryId), this.api().toUUID(queryId), { parameters } as any, false, 1, 50);
        return result?.data ?? {};
      } catch (error) {
        console.warn(`[physical] query ${queryId} failed by id, running its template`, error);
        this.unpublishedQueries.add(queryId);
      }
    }
    return this.graphql(boundaryId, fillQueryTemplate(template, parameters), {});
  }

  /** A raw boundary GraphQL query with variables; its `data` (one list per root field). */
  private async graphql(boundaryId: string, query: string, variables: Record<string, unknown>): Promise<Record<string, PhysicalGraphqlNode[]>> {
    const result: any = await this.api().graphqlClient.getBoundaryApi().boundaryExecuteRawQuery(
      this.api().toUUID(boundaryId),
      { query, variables, pagination: { defaultPageSize: 50, mode: 'on' } } as any,
      false, 1, 50);
    return result?.data ?? {};
  }
}
