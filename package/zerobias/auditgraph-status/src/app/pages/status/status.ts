import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';
import type { SsOptions } from '@zerobias-com/platform-sdk';

import { ZbSessionService } from '../../frame/zb-session.service';
import {
  buildMap, downstream, KINDS, loadRaw, upstream, type CollectionMap, type Health, type Kind, type MapItem, type RootCause,
} from '../../core/collection';

/**
 * Body for "run once". Built as plain JSON on purpose: importing the SsOptions class from a lazy page makes
 * esbuild emit it after platform-sdk's model index, whose enum map reads SsOptions.ActionEnum while the
 * chunk loads, so the whole app fails with "Cannot read properties of undefined (reading 'ActionEnum')".
 * The wire body is the same: EnumValue serializes to its value.
 */
const RUN_ONCE = { action: 'runOnce' } as unknown as SsOptions;

const REFRESH_MS = 60_000;
const KIND_LABELS: Record<Kind, string> = { boundary: 'Boundaries', node: 'Nodes', connection: 'Connections', pipeline: 'Pipelines', auditgraph: 'AuditGraph' };
const KIND_ICONS: Record<Kind, string> = { boundary: 'shield', node: 'dns', connection: 'cable', pipeline: 'conveyor_belt', auditgraph: 'device_hub' };
const HEALTH_LABELS: Record<Health, string> = { ok: 'Working', warn: 'Warning', down: 'Down', blocked: 'Blocked', idle: 'Idle' };

interface LinkView { key: string; d: string; cls: string }
interface ColumnView { kind: Kind; label: string; icon: string; items: MapItem[]; total: number }

/**
 * AuditGraph status: the org's boundaries, hub nodes, connections, pipelines and AuditGraphs, linked the way evidence
 * flows (a boundary has nodes, a node runs connections, a pipeline collects through one, or needs none, and writes into
 * its boundary's AuditGraph). Health flows left to right, so a
 * node that's down shows every pipeline it blocks. Hover or select anything to light up its chain; the panel ranks the
 * root causes by how many pipelines each one takes down.
 */
@Component({
  selector: 'app-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatButtonModule, MatIconModule, MatTooltipModule, ZbEmptyStateContainerComponent],
  template: `
    <header class="head">
      <div class="titles">
        <h1 class="title">AuditGraph status</h1>
        <span class="live" [class.on]="autoRefresh()" data-testid="status-updated">
          <span class="dot"></span>
          @if (loadedAt(); as at) { {{ autoRefresh() ? 'Live' : 'Paused' }} · updated {{ at | date: 'shortTime' }} } @else { Loading… }
        </span>
      </div>
      <div class="tools">
        <label class="search"><mat-icon>search</mat-icon>
          <input placeholder="Find a node, connection, pipeline…" [value]="query()" (input)="onQuery($event)" data-testid="status-search" />
        </label>
        <button type="button" class="toggle" [class.on]="problemsOnly()" (click)="problemsOnly.set(!problemsOnly())"
                [attr.aria-pressed]="problemsOnly()" data-testid="toggle-problems"><mat-icon>report</mat-icon>Problems only</button>
        <button type="button" class="toggle" [class.on]="autoRefresh()" (click)="autoRefresh.set(!autoRefresh())"
                [attr.aria-pressed]="autoRefresh()" matTooltip="Refresh every minute"><mat-icon>autorenew</mat-icon>Live</button>
        <button mat-stroked-button (click)="load()" [disabled]="loading()" data-testid="status-refresh"><mat-icon>refresh</mat-icon>Refresh</button>
      </div>
    </header>

    @if (error(); as e) { <section class="load-error" data-testid="status-error">{{ e }}</section> }

    @if (map(); as m) {
      <section class="stats" data-testid="status-stats">
        <span class="sub">Pipelines</span>
        @for (h of healthOrder; track h) {
          <span class="stat" [class]="'stat ' + h" [attr.data-testid]="'stat-' + h"><b>{{ m.counts[h] }}</b> {{ healthLabels[h] }}</span>
        }
      </section>

      <div class="body">
        <div class="canvas-scroll">
          <div class="canvas" #canvas (mouseleave)="hovered.set(null)">
            <svg class="links" aria-hidden="true">
              @for (l of linkViews(); track l.key) { <path [attr.d]="l.d" [attr.class]="l.cls"></path> }
            </svg>
            @for (col of columns(); track col.kind) {
              <section class="column" [attr.data-testid]="'column-' + col.kind">
                <h2 class="col-head"><mat-icon>{{ col.icon }}</mat-icon>{{ col.label }}<span class="count">{{ col.items.length }}@if (col.items.length !== col.total) {/{{ col.total }}}</span></h2>
                @for (item of col.items; track item.key) {
                  <button type="button" class="card" [class]="'card ' + item.health" [class.selected]="selectedKey() === item.key"
                          [class.dim]="dimmed()[item.key]" [attr.data-key]="item.key" [attr.data-testid]="'card-' + item.key"
                          (mouseenter)="hovered.set(item.key)" (focus)="hovered.set(item.key)" (click)="onSelect(item)">
                    <span class="card-name">{{ item.name }}</span>
                    @if (item.sub) { <span class="card-sub">{{ item.sub }}</span> }
                    @if (item.reason && item.health !== 'ok') { <span class="card-reason">{{ item.reason }}</span> }
                  </button>
                } @empty {
                  <p class="col-empty">None</p>
                }
              </section>
            }
          </div>
        </div>

        <aside class="panel" data-testid="status-panel">
          @if (selected(); as s) {
            <header class="panel-head">
              <span class="badge" [class]="'badge ' + s.health"><mat-icon>{{ kindIcons[s.kind] }}</mat-icon></span>
              <div class="panel-titles">
                <span class="panel-kind">{{ s.kind }} · {{ healthLabels[s.health] }}</span>
                <span class="panel-title" data-testid="panel-title">{{ s.name }}</span>
              </div>
              <button mat-icon-button (click)="selectedKey.set(null)" aria-label="Close"><mat-icon>close</mat-icon></button>
            </header>
            @if (s.reason) { <p class="panel-reason" [class]="'panel-reason ' + s.health" data-testid="panel-reason">{{ s.reason }}</p> }
            <dl class="facts">
              @for (f of selectedFacts(); track f[0]) { <dt>{{ f[0] }}</dt><dd>{{ f[1] }}</dd> }
            </dl>
            <div class="reach">
              <div><b>{{ selectedReach().up }}</b><span>upstream</span></div>
              <div><b>{{ selectedReach().down }}</b><span>downstream</span></div>
              <div><b>{{ selectedReach().pipelines }}</b><span>pipelines depend on it</span></div>
            </div>
            @if (s.kind === 'pipeline') {
              <div class="run-row">
                <button mat-flat-button color="primary" (click)="onRunNow(s)" [disabled]="running()" data-testid="btn-run-now">
                  <mat-icon>play_arrow</mat-icon>Run now</button>
                @if (runMessage(); as rm) { <span class="run-msg" [class.bad]="rm.bad">{{ rm.text }}</span> }
              </div>
            }
          } @else {
            <h2 class="panel-h">Root causes</h2>
            @if (impactful().length) {
              <p class="panel-hint">Fix these first: each one is broken itself, and the pipelines below it are blocked by it.</p>
              <ol class="causes" data-testid="causes">
                @for (c of impactful(); track c.item.key) {
                  <li>
                    <button type="button" class="cause" (click)="onSelect(c.item)" (mouseenter)="hovered.set(c.item.key)"
                            (mouseleave)="hovered.set(null)" [attr.data-testid]="'cause-' + c.item.key">
                      <span class="badge down"><mat-icon>{{ kindIcons[c.item.kind] }}</mat-icon></span>
                      <span class="cause-text">
                        <span class="cause-name">{{ c.item.name }}</span>
                        <span class="cause-sub">{{ c.item.kind }} down · breaks {{ c.pipelines }} pipeline{{ c.pipelines === 1 ? '' : 's' }}@if (c.graphs) { · {{ c.graphs }} AuditGraph{{ c.graphs === 1 ? '' : 's' }} }</span>
                      </span>
                      <mat-icon class="sub">chevron_right</mat-icon>
                    </button>
                  </li>
                }
              </ol>
            } @else {
              <div class="all-good" data-testid="all-good"><mat-icon>verified</mat-icon><b>Every pipeline can collect</b>
                <span>Nothing that is down blocks a pipeline.</span></div>
            }
            @if (harmless().length) {
              <h2 class="panel-h">Also down <span class="sub">· no pipeline depends on these</span></h2>
              <ul class="also" data-testid="also-down">
                @for (c of harmless(); track c.item.key) {
                  <li><button type="button" (click)="onSelect(c.item)" (mouseenter)="hovered.set(c.item.key)" (mouseleave)="hovered.set(null)">
                    <mat-icon>{{ kindIcons[c.item.kind] }}</mat-icon><span>{{ c.item.name }}</span></button></li>
                }
              </ul>
            }
            <h2 class="panel-h">Legend</h2>
            <ul class="legend">
              @for (h of healthOrder; track h) { <li><span class="swatch" [class]="'swatch ' + h"></span>{{ healthLabels[h] }}</li> }
            </ul>
          }
        </aside>
      </div>
    } @else if (loading()) {
      <zb-empty-state-container [loading]="true" class="fill-only"></zb-empty-state-container>
    }
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-sm);
      box-sizing: border-box; padding: var(--zb-spacing-md);
      --ok: var(--zb-color-success); --warn: var(--zb-color-warning); --down: var(--zb-color-error);
      --blocked: var(--zb-color-error); --idle: var(--zb-secondary-text);
    }
    .head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--zb-spacing-sm); }
    .titles { display: flex; flex-direction: column; }
    .title { margin: 0; font-size: 22px; font-weight: 600; }
    .live { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--zb-secondary-text); }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--zb-secondary-text); }
    .live.on .dot { background: var(--ok); animation: pulse 2s ease-in-out infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
    .tools { display: flex; align-items: center; gap: var(--zb-spacing-sm); flex-wrap: wrap; }
    .search {
      display: flex; align-items: center; gap: 4px; height: 36px; padding: 0 10px; min-width: 260px; box-sizing: border-box;
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: var(--zb-background-card);
    }
    .search mat-icon { color: var(--zb-secondary-text); }
    .search input { flex: 1; border: 0; outline: 0; background: none; color: var(--zb-text); font: inherit; }
    .toggle {
      display: inline-flex; align-items: center; gap: 4px; height: 36px; padding: 0 12px; border-radius: 18px;
      border: 1px solid var(--zb-divider); background: transparent; color: var(--zb-text); font: inherit; font-size: 13px; cursor: pointer;
    }
    .toggle mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .toggle.on { border-color: var(--zb-primary); color: var(--zb-primary); }
    .load-error {
      padding: var(--zb-spacing-sm) var(--zb-spacing-md); border-left: 4px solid var(--down); border-radius: var(--zb-radius-md);
      background: var(--zb-background-card);
    }

    .stats { display: flex; align-items: center; gap: var(--zb-spacing-sm); flex-wrap: wrap; font-size: 13px; }
    .stat { display: inline-flex; gap: 4px; padding: 2px 10px; border-radius: 12px; border: 1px solid var(--zb-divider); }
    .stat.ok b { color: var(--ok); } .stat.warn b { color: var(--warn); } .stat.down b, .stat.blocked b { color: var(--down); }

    .body { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--zb-spacing-md); flex: 1 1 auto; min-height: 0; }
    @media (max-width: 1000px) { .body { grid-template-columns: 1fr; } }
    .canvas-scroll {
      overflow: auto; min-height: 0; border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md);
      background: var(--zb-background);
    }
    .canvas {
      position: relative; display: grid; grid-template-columns: repeat(5, minmax(170px, 1fr)); column-gap: 56px;
      padding: var(--zb-spacing-md) var(--zb-spacing-lg); min-width: 1080px; box-sizing: border-box;
    }
    .links { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
    .links path { fill: none; stroke: var(--zb-divider); stroke-width: 1.5; transition: opacity 150ms; }
    .links path.ok { stroke: var(--ok); opacity: 0.45; stroke-dasharray: 6 6; animation: flow 1.2s linear infinite; }
    .links path.warn { stroke: var(--warn); opacity: 0.6; }
    .links path.down, .links path.blocked { stroke: var(--down); opacity: 0.7; stroke-dasharray: 2 5; }
    .links path.idle, .links path.scope { stroke: var(--zb-secondary-text); opacity: 0.25; }
    .links path.lit { opacity: 1; stroke-width: 2.5; }
    .links path.dim { opacity: 0.06; }
    @keyframes flow { to { stroke-dashoffset: -24; } }
    @media (prefers-reduced-motion: reduce) { .links path.ok, .live.on .dot { animation: none; } }

    .column { position: relative; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .col-head {
      display: flex; align-items: center; gap: 6px; margin: 0 0 4px; font-size: 12px; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.05em; color: var(--zb-secondary-text);
    }
    .col-head mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .count { margin-left: auto; font-weight: 500; }
    .col-empty { margin: 0; font-size: 13px; color: var(--zb-secondary-text); }
    .card {
      position: relative; display: flex; flex-direction: column; gap: 2px; width: 100%; padding: 8px 10px; text-align: left;
      border: 1px solid var(--zb-divider); border-left: 4px solid var(--idle); border-radius: var(--zb-radius-md);
      background: var(--zb-background-card); color: var(--zb-text); font: inherit; cursor: pointer;
      transition: opacity 150ms;
    }
    .card:hover, .card:focus-visible, .card.selected { box-shadow: 0 0 0 2px var(--zb-primary); outline: 0; }
    .card.ok { border-left-color: var(--ok); } .card.warn { border-left-color: var(--warn); }
    .card.down { border-left-color: var(--down); background: color-mix(in srgb, var(--down) 10%, var(--zb-background-card)); }
    .card.blocked { border-left-style: dashed; border-left-color: var(--down); }
    .card.dim { opacity: 0.22; }
    .card-name { font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .card-sub { font-size: 11px; color: var(--zb-secondary-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .card-reason { font-size: 11px; color: var(--down); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .card.warn .card-reason { color: var(--warn); }

    .panel {
      display: flex; flex-direction: column; gap: var(--zb-spacing-sm); min-height: 0; overflow-y: auto; padding: var(--zb-spacing-md);
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: var(--zb-background-card);
    }
    .panel-h { margin: 0; font-size: 14px; font-weight: 600; }
    .panel-hint { margin: 0; font-size: 12px; color: var(--zb-secondary-text); }
    .panel-head { display: flex; align-items: flex-start; gap: var(--zb-spacing-sm); }
    .panel-titles { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .panel-kind { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--zb-secondary-text); }
    .panel-title { font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
    .badge {
      flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; color: var(--zb-background);
      background: var(--idle);
    }
    .badge mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .badge.ok { background: var(--ok); } .badge.warn { background: var(--warn); } .badge.down, .badge.blocked { background: var(--down); }
    .panel-reason { margin: 0; padding: var(--zb-spacing-sm); font-size: 12px; border-left: 4px solid var(--down); border-radius: var(--zb-radius-sm); background: var(--zb-background); overflow-wrap: anywhere; }
    .panel-reason.warn { border-left-color: var(--warn); }
    .facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px var(--zb-spacing-md); margin: 0; font-size: 13px; }
    .facts dt { color: var(--zb-secondary-text); } .facts dd { margin: 0; overflow-wrap: anywhere; }
    .reach { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--zb-spacing-xs); text-align: center; }
    .reach div { display: flex; flex-direction: column; padding: var(--zb-spacing-xs); border-radius: var(--zb-radius-sm); background: var(--zb-background); }
    .reach b { font-size: 20px; } .reach span { font-size: 11px; color: var(--zb-secondary-text); }
    .run-row { display: flex; align-items: center; gap: var(--zb-spacing-sm); flex-wrap: wrap; }
    .run-msg { font-size: 12px; color: var(--ok); } .run-msg.bad { color: var(--down); }
    .causes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .cause {
      display: flex; align-items: center; gap: var(--zb-spacing-sm); width: 100%; padding: 8px; text-align: left; cursor: pointer;
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: transparent; color: var(--zb-text); font: inherit;
    }
    .cause:hover { border-color: var(--down); }
    .cause-text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .cause-name { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cause-sub { font-size: 12px; color: var(--zb-secondary-text); }
    .all-good { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: var(--zb-spacing-md); text-align: center; font-size: 13px; }
    .all-good mat-icon { font-size: 40px; width: 40px; height: 40px; color: var(--ok); }
    .sub, .all-good span { color: var(--zb-secondary-text); }
    .also { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    .also button { display: flex; align-items: center; gap: 6px; width: 100%; padding: 4px 0; border: 0; background: none; color: var(--zb-text); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
    .also button:hover span { color: var(--down); }
    .also mat-icon { flex: none; font-size: 16px; width: 16px; height: 16px; color: var(--down); }
    .also span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .legend { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 12px; }
    .legend li { display: flex; align-items: center; gap: 6px; }
    .swatch { width: 14px; height: 10px; border-radius: 2px; border-left: 4px solid var(--idle); background: var(--zb-background); }
    .swatch.ok { border-left-color: var(--ok); } .swatch.warn { border-left-color: var(--warn); }
    .swatch.down { border-left-color: var(--down); background: color-mix(in srgb, var(--down) 25%, var(--zb-background)); }
    .swatch.blocked { border-left: 4px dashed var(--down); }
  `,
})
export class StatusPage {
  private readonly session = inject(ZbSessionService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly canvas = viewChild<ElementRef<HTMLElement>>('canvas');

  protected readonly healthOrder: Health[] = ['down', 'blocked', 'warn', 'ok', 'idle'];
  protected readonly healthLabels = HEALTH_LABELS;
  protected readonly kindIcons = KIND_ICONS;

  protected readonly map = signal<CollectionMap | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadedAt = signal<Date | null>(null);
  protected readonly query = signal('');
  protected readonly problemsOnly = signal(false);
  protected readonly autoRefresh = signal(true);
  protected readonly hovered = signal<string | null>(null);
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly running = signal(false);
  protected readonly runMessage = signal<{ text: string; bad: boolean } | null>(null);
  private readonly geometry = signal<LinkView[]>([]);

  protected readonly impactful = computed(() => this.map()?.causes.filter((c) => c.pipelines > 0) ?? []);
  protected readonly harmless = computed(() => this.map()?.causes.filter((c) => c.pipelines === 0) ?? []);

  protected readonly selected = computed(() => {
    const key = this.selectedKey();
    return key ? (this.map()?.items.get(key) ?? null) : null;
  });
  protected readonly selectedFacts = computed(() => Object.entries(this.selected()?.detail ?? {}));
  protected readonly selectedReach = computed(() => {
    const s = this.selected();
    const m = this.map();
    if (!s || !m) return { up: 0, down: 0, pipelines: 0 };
    const below = downstream(s, m.items);
    return { up: upstream(s, m.items).size, down: below.size, pipelines: [...below].filter((k) => k.startsWith('pipeline:')).length };
  });

  /** What's visible: everything, or only the chains with a problem, narrowed by the search. */
  private readonly visible = computed(() => {
    const m = this.map();
    if (!m) return new Set<string>();
    const keys = new Set<string>();
    const withChain = (item: MapItem) => {
      keys.add(item.key);
      upstream(item, m.items).forEach((k) => keys.add(k));
      downstream(item, m.items).forEach((k) => keys.add(k));
    };
    const q = this.query().trim().toLowerCase();
    for (const item of m.items.values()) {
      const problem = item.health === 'down' || item.health === 'blocked' || item.health === 'warn';
      const matches = !q || item.name.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q);
      if (matches && (!this.problemsOnly() || problem)) withChain(item);
    }
    return keys;
  });

  protected readonly columns = computed<ColumnView[]>(() => {
    const m = this.map();
    if (!m) return [];
    const visible = this.visible();
    return KINDS.map((kind) => ({
      kind, label: KIND_LABELS[kind], icon: KIND_ICONS[kind],
      items: m.columns[kind].filter((i) => visible.has(i.key)), total: m.columns[kind].length,
    }));
  });

  /** The chain of the hovered (else selected) item; null when nothing is active. */
  private readonly lineage = computed(() => {
    const key = this.hovered() ?? this.selectedKey();
    const m = this.map();
    const item = key ? m?.items.get(key) : undefined;
    if (!item || !m) return null;
    return new Set([item.key, ...upstream(item, m.items), ...downstream(item, m.items)]);
  });
  protected readonly dimmed = computed(() => {
    const lineage = this.lineage();
    const out: Record<string, boolean> = {};
    if (!lineage) return out;
    for (const key of this.visible()) out[key] = !lineage.has(key);
    return out;
  });
  protected readonly linkViews = computed(() => {
    const lineage = this.lineage();
    return this.geometry().map((l) => {
      const [from, to] = l.key.split('>');
      const state = !lineage ? '' : lineage.has(from) && lineage.has(to) ? ' lit' : ' dim';
      return { ...l, cls: l.cls + state };
    });
  });

  constructor() {
    effect(() => {
      const api = this.session.api();
      this.session.org();
      if (api) untracked(() => void this.load());
    });

    // Redraw the links whenever the cards move: new data, a filter, or a resize.
    effect(() => {
      this.columns();
      this.selectedKey();
      untracked(() => this.scheduleLayout());
    });
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.scheduleLayout());
      observer?.observe(this.host.nativeElement);
      const timer = setInterval(() => {
        if (this.autoRefresh() && !document.hidden && !this.loading()) void this.load();
      }, REFRESH_MS);
      destroyRef.onDestroy(() => {
        observer?.disconnect();
        clearInterval(timer);
      });
    });
  }

  async load(): Promise<void> {
    const api = this.session.api();
    if (!api) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      this.map.set(buildMap(await loadRaw(api)));
      this.loadedAt.set(new Date());
    } catch (err) {
      console.error('Loading the map failed', err);
      this.error.set('The map could not be loaded. Try Refresh.');
    } finally {
      this.loading.set(false);
    }
  }

  onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  onSelect(item: MapItem): void {
    this.selectedKey.set(this.selectedKey() === item.key ? null : item.key);
    this.runMessage.set(null);
    queueMicrotask(() => {
      const cards = this.canvas()?.nativeElement.querySelectorAll<HTMLElement>('[data-key]') ?? [];
      [...cards].find((el) => el.dataset['key'] === item.key)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    });
  }

  async onRunNow(item: MapItem): Promise<void> {
    const api = this.session.api();
    if (!api) return;
    this.running.set(true);
    this.runMessage.set(null);
    try {
      await api.platformClient.getPipelineApi().performActionOnPipeline(api.toUUID(item.id), RUN_ONCE);
      this.runMessage.set({ text: 'Run started.', bad: false });
    } catch (err) {
      console.error('Run now failed', err);
      this.runMessage.set({ text: 'The run could not be started.', bad: true });
    } finally {
      this.running.set(false);
    }
  }

  private layoutQueued = false;
  private scheduleLayout(): void {
    if (this.layoutQueued) return;
    this.layoutQueued = true;
    requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layout();
    });
  }

  /** Measures the cards and draws a curve from each item's right edge to each dependent's left edge. */
  private layout(): void {
    const canvas = this.canvas()?.nativeElement;
    const m = this.map();
    if (!canvas || !m) return;
    const origin = canvas.getBoundingClientRect();
    const boxes = new Map<string, DOMRect>();
    canvas.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => boxes.set(el.dataset['key']!, el.getBoundingClientRect()));
    const links: LinkView[] = [];
    for (const [key, from] of boxes) {
      const item = m.items.get(key);
      for (const downKey of item?.down ?? []) {
        const to = boxes.get(downKey);
        if (!to) continue;
        const x1 = from.right - origin.left;
        const y1 = from.top + from.height / 2 - origin.top;
        const x2 = to.left - origin.left;
        const y2 = to.top + to.height / 2 - origin.top;
        const bend = Math.max(24, (x2 - x1) / 2);
        // Boundary links show scope, not a working chain: draw them plain. A link into an AuditGraph shows whether that
        // pipeline is writing to it (the pipeline's health); every other link shows the health of what it feeds.
        const target = m.items.get(downKey)!;
        const cls = item!.kind === 'boundary' ? 'scope' : target.kind === 'auditgraph' ? item!.health : target.health;
        links.push({ key: `${key}>${downKey}`, d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`, cls });
      }
    }
    this.geometry.set(links);
  }
}

export type { RootCause };
