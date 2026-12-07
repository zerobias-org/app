import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ZbDonutComponent,
  ZbEmptyStateContainerComponent,
  ZbResourceStatusComponent,
  ZbSimplePanelComponent,
} from '@zerobias-org/ngx-library';

import { ZbSessionService } from '../../frame/zb-session.service';
import {
  HEALTH_COLORS,
  HEALTH_LABELS,
  isStale,
  loadAllPipelines,
  type PipelineHealth,
  type PipelineRow,
} from '../../core/pipelines';
import { RelativeTimePipe } from '../../core/relative-time.pipe';

const HEALTH_ORDER: PipelineHealth[] = ['error', 'warning', 'ok', 'never_run'];
const ATTENTION_LIMIT = 8;

/**
 * Overview: how the org's pipelines are doing at a glance. Counts by health, the overall success rate, the pipelines
 * that are failing or warning (most recent first) and the active ones that haven't succeeded in a week.
 */
@Component({
  selector: 'app-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, RouterLink, MatButtonModule, MatIconModule, MatTooltipModule,
    ZbDonutComponent, ZbEmptyStateContainerComponent, ZbResourceStatusComponent, ZbSimplePanelComponent, RelativeTimePipe,
  ],
  template: `
    <header class="head">
      <div>
        <h1 class="title">Overview</h1>
        <span class="sub" data-testid="overview-updated">
          @if (loadedAt(); as at) { Updated {{ at | date: 'shortTime' }} } @else { Loading pipelines… }
        </span>
      </div>
      <button mat-stroked-button (click)="load()" [disabled]="loading()" data-testid="overview-refresh">
        <mat-icon>refresh</mat-icon>Refresh
      </button>
    </header>

    @if (error(); as e) {
      <section class="load-error" data-testid="overview-error">{{ e }}</section>
    }

    @if (loading() && !rows().length) {
      <zb-empty-state-container [loading]="true" [fill]="true"></zb-empty-state-container>
    } @else if (!rows().length) {
      <zb-empty-state-container [fill]="true" data-testid="overview-empty">
        <span class="empty-title">No pipelines in this org</span>
        <span class="empty-hint">Pipelines are set up on a boundary's products, in the Boundary Manager.</span>
      </zb-empty-state-container>
    } @else {
      <section class="tiles" data-testid="overview-tiles">
        <a class="tile" routerLink="/pipelines" data-testid="tile-active">
          <span class="tile-value">{{ activeCount() }}</span><span class="tile-label">Active pipelines</span>
          <span class="tile-foot">{{ rows().length }} in total</span>
        </a>
        @for (h of healthOrder; track h) {
          <a class="tile" [class]="'tile ' + h" routerLink="/pipelines" [queryParams]="{ executionStatus: h }"
             [attr.data-testid]="'tile-' + h">
            <span class="tile-value">{{ counts()[h] }}</span><span class="tile-label">{{ labels[h] }}</span>
          </a>
        }
        <div class="tile" data-testid="tile-success">
          <span class="tile-value">{{ successRate() === null ? '—' : successRate() + '%' }}</span>
          <span class="tile-label">Runs succeeded</span>
          <span class="tile-foot">{{ totalRuns() }} runs</span>
        </div>
      </section>

      <div class="cols">
        <zb-simple-panel title="By health" mode="flat" [showHeader]="true" class="donut-panel">
          <div class="donut">
            <zb-donut [data]="donut()" [showLegend]="false" [size]="170" centerMode="stacked"
                      [centerMain]="'' + rows().length" centerSub="pipelines"></zb-donut>
            <ul class="legend">
              @for (d of donut(); track d.label) {
                <li><span class="swatch" [style.background]="d.color"></span>{{ d.label }}<b>{{ d.value }}</b></li>
              }
            </ul>
          </div>
        </zb-simple-panel>

        <zb-simple-panel [title]="'Needs attention (' + attention().length + ')'" mode="flat" [showHeader]="true"
                         data-testid="overview-attention">
          @if (attention().length) {
            <ul class="list">
              @for (r of attentionShown(); track r.id) {
                <li class="item">
                  <zb-resource-status [label]="r.health === 'error' ? 'failed' : 'warning'" [pill]="true"></zb-resource-status>
                  <div class="item-text">
                    <a class="item-name" routerLink="/pipelines" [queryParams]="{ pipeline: r.id }"
                       [attr.data-testid]="'attention-' + r.id">{{ r.name }}</a>
                    <span class="item-sub">{{ r.boundaryName }}@if (r.productName) { · {{ r.productName }} }</span>
                    @if (r.lastError) { <span class="item-error" [matTooltip]="r.lastError">{{ r.lastError }}</span> }
                  </div>
                  <span class="item-when" [matTooltip]="(r.lastRunAt | date: 'medium') ?? ''">{{ r.lastRunAt | relativeTime }}</span>
                </li>
              }
            </ul>
            @if (attention().length > attentionShown().length) {
              <a mat-button routerLink="/pipelines" [queryParams]="{ executionStatus: 'error' }">See all failing</a>
            }
          } @else {
            <p class="none"><mat-icon>check_circle</mat-icon>Nothing is failing or warning.</p>
          }
        </zb-simple-panel>

        <zb-simple-panel [title]="'Not succeeded in ' + staleDays + ' days (' + stale().length + ')'" mode="flat"
                         [showHeader]="true" data-testid="overview-stale">
          @if (stale().length) {
            <ul class="list">
              @for (r of staleShown(); track r.id) {
                <li class="item">
                  <mat-icon class="stale-icon">schedule</mat-icon>
                  <div class="item-text">
                    <a class="item-name" routerLink="/pipelines" [queryParams]="{ pipeline: r.id }">{{ r.name }}</a>
                    <span class="item-sub">{{ r.boundaryName }}</span>
                  </div>
                  <span class="item-when">@if (r.lastSuccessAt) { last ok {{ r.lastSuccessAt | relativeTime }} } @else { never succeeded }</span>
                </li>
              }
            </ul>
          } @else {
            <p class="none"><mat-icon>check_circle</mat-icon>Every active pipeline succeeded this week.</p>
          }
        </zb-simple-panel>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow-y: auto; gap: var(--zb-spacing-md);
      box-sizing: border-box; padding: var(--zb-spacing-md);
    }
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--zb-spacing-md); }
    .title { margin: 0; font-size: 22px; font-weight: 600; }
    .sub { font-size: 13px; color: var(--zb-secondary-text); }
    .load-error {
      padding: var(--zb-spacing-sm) var(--zb-spacing-md); border-left: 4px solid var(--zb-color-error);
      border-radius: var(--zb-radius-md); background: var(--zb-background-card); color: var(--zb-text);
    }
    .empty-title { font-weight: 600; color: var(--zb-text); }
    .empty-hint { font-size: 13px; color: var(--zb-secondary-text); text-align: center; }

    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: var(--zb-spacing-sm); }
    .tile {
      display: flex; flex-direction: column; gap: 2px; padding: var(--zb-spacing-sm) var(--zb-spacing-md);
      border: 1px solid var(--zb-divider); border-left: 4px solid var(--zb-divider); border-radius: var(--zb-radius-md);
      background: var(--zb-background-card); color: var(--zb-text); text-decoration: none;
    }
    a.tile:hover { border-color: var(--zb-primary); }
    .tile.ok { border-left-color: var(--zb-color-success); }
    .tile.warning { border-left-color: var(--zb-color-warning); }
    .tile.error { border-left-color: var(--zb-color-error); }
    .tile-value { font-size: 26px; font-weight: 500; line-height: 1.2; color: var(--zb-text); }
    .tile-label { font-size: 13px; color: var(--zb-text); }
    .tile-foot { font-size: 12px; color: var(--zb-secondary-text); }

    .cols { display: grid; grid-template-columns: minmax(260px, 320px) minmax(0, 1fr) minmax(0, 1fr); gap: var(--zb-spacing-md); align-items: start; }
    @media (max-width: 1100px) { .cols { grid-template-columns: 1fr; } }
    .donut { display: flex; align-items: center; justify-content: center; gap: var(--zb-spacing-md); padding: var(--zb-spacing-md); flex-wrap: wrap; }
    .legend { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
    .legend li { display: flex; align-items: center; gap: var(--zb-spacing-xs); }
    .legend b { margin-left: auto; padding-left: var(--zb-spacing-sm); font-weight: 600; }
    .swatch { width: 10px; height: 10px; border-radius: 2px; }

    .list { list-style: none; margin: 0; padding: 0 var(--zb-spacing-md); }
    .item { display: flex; align-items: flex-start; gap: var(--zb-spacing-sm); padding: var(--zb-spacing-sm) 0; }
    .item + .item { border-top: 1px solid var(--zb-divider); }
    .item-text { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; gap: 2px; }
    .item-name { color: var(--zb-primary); text-decoration: none; font-weight: 500; }
    .item-sub { font-size: 12px; color: var(--zb-secondary-text); }
    .item-error {
      font-size: 12px; color: var(--zb-color-error); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .item-when { flex: none; font-size: 12px; color: var(--zb-secondary-text); white-space: nowrap; }
    .stale-icon { color: var(--zb-secondary-text); }
    .none { display: flex; align-items: center; gap: var(--zb-spacing-xs); margin: 0; padding: var(--zb-spacing-md); color: var(--zb-secondary-text); }
    .none mat-icon { color: var(--zb-color-success); }
  `,
})
export class OverviewPage {
  private readonly session = inject(ZbSessionService);

  protected readonly healthOrder = HEALTH_ORDER;
  protected readonly labels = HEALTH_LABELS;
  protected readonly staleDays = 7;

  protected readonly rows = signal<PipelineRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadedAt = signal<Date | null>(null);

  protected readonly activeCount = computed(() => this.rows().filter((r) => r.adminStatus === 'on').length);
  protected readonly counts = computed(() => {
    const counts: Record<PipelineHealth, number> = { ok: 0, warning: 0, error: 0, never_run: 0 };
    for (const r of this.rows()) counts[r.health]++;
    return counts;
  });
  protected readonly totalRuns = computed(() => this.rows().reduce((n, r) => n + r.jobCount, 0));
  /** Successful runs over all runs, weighted by each pipeline's run count. */
  protected readonly successRate = computed(() => {
    const runs = this.totalRuns();
    if (!runs) return null;
    const ok = this.rows().reduce((n, r) => n + (r.successRate ?? 0) * r.jobCount / 100, 0);
    return Math.round((ok / runs) * 100);
  });
  protected readonly donut = computed(() =>
    HEALTH_ORDER.filter((h) => this.counts()[h] > 0).map((h) => ({ label: HEALTH_LABELS[h], value: this.counts()[h], color: HEALTH_COLORS[h] })),
  );
  protected readonly attention = computed(() =>
    this.rows()
      .filter((r) => r.health === 'error' || r.health === 'warning')
      .sort((a, b) => (b.lastRunAt?.getTime() ?? 0) - (a.lastRunAt?.getTime() ?? 0)),
  );
  protected readonly attentionShown = computed(() => this.attention().slice(0, ATTENTION_LIMIT));
  protected readonly stale = computed(() => this.rows().filter((r) => isStale(r)));
  protected readonly staleShown = computed(() => this.stale().slice(0, ATTENTION_LIMIT));

  constructor() {
    // Load once the frame's client is ready, and again when the org changes.
    effect(() => {
      const api = this.session.api();
      this.session.org();
      if (api) untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const api = this.session.api();
    if (!api) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      this.rows.set(await loadAllPipelines(api));
      this.loadedAt.set(new Date());
    } catch (err) {
      console.error('Loading pipelines failed', err);
      this.error.set('The pipelines could not be loaded. Try Refresh.');
    } finally {
      this.loading.set(false);
    }
  }
}
