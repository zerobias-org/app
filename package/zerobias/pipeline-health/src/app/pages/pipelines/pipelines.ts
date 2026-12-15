import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ZB_TABLE_MODE,
  ZbEmptyStateContainerComponent,
  ZbRemoteTableComponent,
  ZbRemoteTableContainerComponent,
  ZbRemoteTableService,
  ZbResourceStatusComponent,
  type ZbRemoteTableConfig,
} from '@zerobias-org/ngx-library';
import type { PipelineJobAttemptGroup, SsOptions } from '@zerobias-com/platform-sdk';

import { ZbSessionService } from '../../frame/zb-session.service';
import { errorText, HEALTH_LABELS, toDate, toRow, type PipelineHealth, type PipelineRow } from '../../core/pipelines';
import { RelativeTimePipe } from '../../core/relative-time.pipe';

/**
 * Body for "run once". Built as plain JSON on purpose: importing the SsOptions class from a lazy page makes
 * esbuild emit it after platform-sdk's model index, whose enum map reads SsOptions.ActionEnum while the
 * chunk loads, so the whole app fails with "Cannot read properties of undefined (reading 'ActionEnum')".
 * The wire body is the same: EnumValue serializes to its value.
 */
const RUN_ONCE = { action: 'runOnce' } as unknown as SsOptions;

/** One run (an attempt group: the first try and its retries) as the panel shows it. */
interface RunRow {
  id: string;
  status: string;
  startedAt: Date | null;
  attempts: number;
  retried: boolean;
  failure: string | null;
}

type HealthFilter = PipelineHealth | 'all';
const FILTERS: HealthFilter[] = ['all', 'error', 'warning', 'ok', 'never_run'];
/** zb-resource-status colors by these words. */
const STATUS_WORD: Record<string, string> = { ok: 'ok', warning: 'warning', error: 'failed', never_run: 'never run' };

/**
 * Pipelines: every pipeline in the org, server-paged and searchable, filtered by health. Clicking a row opens its
 * recent runs beside the table, with Run now. `?executionStatus=` and `?pipeline=` (from the Overview's links) pick
 * the filter and the open pipeline.
 *
 * (Not OnPush: the remote table's base class sets plain fields such as `loading`.)
 */
@Component({
  selector: 'app-pipelines',
  imports: [
    DatePipe, MatButtonModule, MatIconModule, MatTableModule, MatTooltipModule,
    ZbEmptyStateContainerComponent, ZbRemoteTableComponent, ZbResourceStatusComponent, RelativeTimePipe,
  ],
  providers: [ZbRemoteTableService],
  template: `
    <header class="head">
      <h1 class="title">Pipelines</h1>
      <div class="filters" role="group" aria-label="Health">
        @for (f of filters; track f) {
          <button type="button" class="filter" [class.on]="health() === f" (click)="onFilter(f)"
                  [attr.aria-pressed]="health() === f" [attr.data-testid]="'filter-' + f">
            {{ f === 'all' ? 'All' : labels[f] }}
          </button>
        }
      </div>
    </header>

    <div class="body" [class.with-panel]="selected()">
      <div class="table-container">
        <zb-remote-table [columns]="displayColumns" [columnLabels]="displayColumnLabels" [loading]="loading"
                         [selectableRows]="false" [rowClickEnabled]="true" (rowClick)="onPipelineClick($event)"
                         searchPageKey="keywords">
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['name'] }}</th>
            <td mat-cell *matCellDef="let r" [class.selected]="selected()?.id === r.id">
              <div class="name-cell">
                @if (r.productImageUrl) { <img class="logo" [src]="r.productImageUrl" alt="" /> }
                <div class="name-text">
                  <span class="name" [attr.data-testid]="'pipeline-' + r.id">{{ r.name }}</span>
                  <span class="name-sub">{{ r.boundaryName }}@if (r.productName) { · {{ r.productName }} }</span>
                </div>
              </div>
            </td>
          </ng-container>

          <ng-container matColumnDef="health">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['health'] }}</th>
            <td mat-cell *matCellDef="let r">
              <zb-resource-status [label]="statusWord[r.health]" [pill]="true"></zb-resource-status>
              @if (r.adminStatus !== 'on') { <span class="paused">{{ r.adminStatus }}</span> }
            </td>
          </ng-container>

          <ng-container matColumnDef="successRate">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['successRate'] }}</th>
            <td mat-cell *matCellDef="let r">
              @if (r.successRate === null) { <span class="muted">—</span> } @else {
                <span class="rate"><span class="bar"><span class="bar-fill" [style.width.%]="r.successRate"></span></span>{{ r.successRate }}%</span>
              }
            </td>
          </ng-container>

          <ng-container matColumnDef="lastRunAt">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['lastRunAt'] }}</th>
            <td mat-cell *matCellDef="let r" [matTooltip]="(r.lastRunAt | date: 'medium') ?? ''">{{ r.lastRunAt | relativeTime }}</td>
          </ng-container>

          <ng-container matColumnDef="nextRunAt">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['nextRunAt'] }}</th>
            <td mat-cell *matCellDef="let r" [matTooltip]="(r.nextRunAt | date: 'medium') ?? ''">
              @if (r.nextRunAt) { {{ r.nextRunAt | relativeTime }}<span class="muted"> · </span> }<span [class.muted]="r.nextRunAt">{{ r.frequency || '—' }}</span>
            </td>
          </ng-container>
        </zb-remote-table>
      </div>

      @if (selected(); as p) {
        <aside class="panel" data-testid="pipeline-panel">
          <header class="panel-head">
            <div class="name-text">
              <span class="panel-title">{{ p.name }}</span>
              <span class="name-sub">{{ p.boundaryName }}@if (p.productName) { · {{ p.productName }} }</span>
            </div>
            <button mat-icon-button (click)="onClose()" aria-label="Close" data-testid="panel-close"><mat-icon>close</mat-icon></button>
          </header>

          <dl class="facts">
            <dt>Health</dt><dd><zb-resource-status [label]="statusWord[p.health]" [pill]="true"></zb-resource-status></dd>
            <dt>Status</dt><dd>{{ p.adminStatus }}</dd>
            <dt>Schedule</dt><dd>{{ p.frequency || '—' }}@if (p.nextRunAt) { · next {{ p.nextRunAt | relativeTime }} }</dd>
            <dt>Succeeded</dt><dd>@if (p.successRate === null) { no runs yet } @else { {{ p.successRate }}% of {{ p.jobCount }} runs }</dd>
            <dt>Last success</dt><dd>{{ p.lastSuccessAt | relativeTime }}</dd>
          </dl>

          @if (p.lastError) {
            <section class="last-error" data-testid="panel-last-error"><b>Last error</b><span>{{ p.lastError }}</span></section>
          }

          <div class="run-row">
            <button mat-flat-button color="primary" (click)="onRunNow(p)" [disabled]="running() || p.adminStatus === 'draft'"
                    data-testid="btn-run-now"><mat-icon>play_arrow</mat-icon>Run now</button>
            @if (runMessage(); as m) { <span class="run-msg" [class.bad]="m.bad" data-testid="run-message">{{ m.text }}</span> }
          </div>

          <h3 class="runs-title">Recent runs</h3>
          @if (runsLoading()) {
            <zb-empty-state-container [loading]="true"></zb-empty-state-container>
          } @else if (!runs().length) {
            <p class="muted">No runs yet.</p>
          } @else {
            <ol class="runs" data-testid="runs">
              @for (run of runs(); track run.id) {
                <li class="run">
                  <zb-resource-status [label]="run.status" [pill]="true"></zb-resource-status>
                  <div class="run-text">
                    <span [matTooltip]="(run.startedAt | date: 'medium') ?? ''">{{ run.startedAt | relativeTime }}</span>
                    <span class="muted">{{ run.attempts }} attempt{{ run.attempts === 1 ? '' : 's' }}@if (run.retried) { · retried }</span>
                    @if (run.failure) { <span class="run-failure">{{ run.failure }}</span> }
                  </div>
                </li>
              }
            </ol>
          }
        </aside>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-md);
      box-sizing: border-box; padding: var(--zb-spacing-md);
    }
    .head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--zb-spacing-sm); }
    .title { margin: 0; font-size: 22px; font-weight: 600; }
    .filters { display: flex; gap: var(--zb-spacing-xs); flex-wrap: wrap; }
    .filter {
      height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--zb-divider);
      background: transparent; color: var(--zb-text); font: inherit; font-size: 13px; cursor: pointer;
    }
    .filter.on { border-color: var(--zb-primary); color: var(--zb-primary); }

    .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--zb-spacing-md); flex: 1 1 auto; min-height: 0; }
    .body.with-panel { grid-template-columns: minmax(0, 1fr) 380px; }
    .table-container { min-height: 400px; display: flex; flex-direction: column; }
    td.selected { box-shadow: inset 3px 0 0 var(--zb-primary); }

    .name-cell { display: flex; align-items: center; gap: var(--zb-spacing-sm); min-width: 0; }
    .logo { flex: none; width: 20px; height: 20px; object-fit: contain; }
    .name-text { display: flex; flex-direction: column; min-width: 0; }
    .name { font-weight: 500; }
    .name-sub { font-size: 12px; color: var(--zb-secondary-text); }
    .paused { margin-left: var(--zb-spacing-xs); font-size: 12px; color: var(--zb-secondary-text); }
    .muted { color: var(--zb-secondary-text); }
    .rate { display: inline-flex; align-items: center; gap: var(--zb-spacing-xs); }
    .bar { width: 60px; height: 6px; border-radius: 3px; background: var(--zb-divider); overflow: hidden; }
    .bar-fill { display: block; height: 100%; background: var(--zb-color-success); }

    .panel {
      display: flex; flex-direction: column; gap: var(--zb-spacing-sm); min-height: 0; overflow-y: auto;
      padding: var(--zb-spacing-md); border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md);
      background: var(--zb-background-card);
    }
    .panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--zb-spacing-sm); }
    .panel-title { font-size: 16px; font-weight: 600; }
    .facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px var(--zb-spacing-md); margin: 0; font-size: 13px; }
    .facts dt { color: var(--zb-secondary-text); }
    .facts dd { margin: 0; }
    .last-error {
      display: flex; flex-direction: column; gap: 2px; padding: var(--zb-spacing-sm); font-size: 12px;
      border-left: 4px solid var(--zb-color-error); border-radius: var(--zb-radius-sm); background: var(--zb-background);
      overflow-wrap: anywhere;
    }
    .run-row { display: flex; align-items: center; gap: var(--zb-spacing-sm); flex-wrap: wrap; }
    .run-msg { font-size: 12px; color: var(--zb-color-success); }
    .run-msg.bad { color: var(--zb-color-error); }
    .runs-title { margin: var(--zb-spacing-sm) 0 0; font-size: 14px; font-weight: 600; }
    .runs { list-style: none; margin: 0; padding: 0; }
    .run { display: flex; align-items: flex-start; gap: var(--zb-spacing-sm); padding: var(--zb-spacing-xs) 0; font-size: 13px; }
    .run + .run { border-top: 1px solid var(--zb-divider); }
    .run-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .run-failure { font-size: 12px; color: var(--zb-color-error); overflow-wrap: anywhere; }
  `,
})
export class PipelinesPage extends ZbRemoteTableContainerComponent {
  private readonly session = inject(ZbSessionService);

  protected readonly filters = FILTERS;
  protected readonly labels = HEALTH_LABELS;
  protected readonly statusWord = STATUS_WORD;

  protected readonly health = signal<HealthFilter>('all');
  protected readonly selected = signal<PipelineRow | null>(null);
  protected readonly runs = signal<RunRow[]>([]);
  protected readonly runsLoading = signal(false);
  protected readonly running = signal(false);
  protected readonly runMessage = signal<{ text: string; bad: boolean } | null>(null);

  override mode = ZB_TABLE_MODE.COMPONENT;
  override config: ZbRemoteTableConfig = { pageSize: 50, searchParams: ['keywords'] };
  override displayColumns = ['name', 'health', 'successRate', 'lastRunAt', 'nextRunAt'];
  override displayColumnLabels: Record<string, string> = {
    name: 'Pipeline',
    health: 'Health',
    successRate: 'Succeeded',
    lastRunAt: 'Last run',
    nextRunAt: 'Schedule',
  };

  // The base needs these three through super(), so they can't move to inject().
  constructor(activatedRoute: ActivatedRoute, router: Router, tableService: ZbRemoteTableService) {
    super(activatedRoute, router, tableService);
    const query = activatedRoute.snapshot.queryParamMap;
    const status = query.get('executionStatus') as HealthFilter | null;
    if (status && FILTERS.includes(status)) this.health.set(status);
    // The open pipeline is the URL's `?pipeline=<id>`: a link (the Overview's, or the portal opening a pipeline here,
    // see the route's resourceQuery), Back and a shared URL all open the same one, and a close takes it out.
    activatedRoute.queryParamMap
      .pipe(map((q) => q.get('pipeline')), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((pipelineId) => {
        if (!pipelineId) this.clearSelection();
        else if (this.selected()?.id !== pipelineId) void this.open(pipelineId);
      });
  }

  override list(): void {
    const api = this.session.api();
    if (!api) return;
    const params = this.tableService.getRequestParams();
    const health = this.health();

    this.loading = true;
    api.platformClient
      .getPipelineApi()
      .list(
        params['pageNumber'], params['pageSize'], params['keywords'] || undefined,
        undefined, undefined, undefined, undefined,
        health === 'all' ? undefined : (health as never),
      )
      .then((results) => {
        const items = results.items.map(toRow);
        this.tableService.setData({ items, count: results.count ?? items.length });
      })
      .catch((err) => {
        console.error('Listing pipelines failed', err);
        this.tableService.setData({ items: [], count: 0 });
      })
      .finally(() => {
        this.loading = false;
      });
  }

  onFilter(filter: HealthFilter): void {
    if (filter === this.health()) return;
    this.health.set(filter);
    this.tableService.resetPageIndex();
    this.list();
  }

  onPipelineClick(row: PipelineRow): void {
    if (this.selected()?.id === row.id) return;
    this.selected.set(row);
    void this.loadRuns(row.id);
    void this.router.navigate([], { queryParams: { pipeline: row.id }, queryParamsHandling: 'merge' });
  }

  onClose(): void {
    this.clearSelection();
    void this.router.navigate([], { queryParams: { pipeline: null }, queryParamsHandling: 'merge' });
  }

  private clearSelection(): void {
    this.selected.set(null);
    this.runs.set([]);
    this.runMessage.set(null);
  }

  async onRunNow(p: PipelineRow): Promise<void> {
    const api = this.session.api();
    if (!api) return;
    this.running.set(true);
    this.runMessage.set(null);
    try {
      await api.platformClient.getPipelineApi().performActionOnPipeline(api.toUUID(p.id), RUN_ONCE);
      this.runMessage.set({ text: 'Run started. It shows under Recent runs once the collector picks it up.', bad: false });
      setTimeout(() => void this.loadRuns(p.id), 3000);
    } catch (err) {
      console.error('Run now failed', err);
      this.runMessage.set({ text: errorText(err) ?? 'The run could not be started.', bad: true });
    } finally {
      this.running.set(false);
    }
  }

  /** Open a pipeline by id (from a link): fetch it, since it may not be on the table's first page. */
  private async open(pipelineId: string): Promise<void> {
    const api = await this.waitForApi();
    try {
      const pipeline = await api.platformClient.getPipelineApi().get(api.toUUID(pipelineId));
      this.selected.set(toRow(pipeline as never));
      await this.loadRuns(pipelineId);
    } catch (err) {
      console.error('Opening the pipeline failed', err);
    }
  }

  private async loadRuns(pipelineId: string): Promise<void> {
    const api = this.session.api();
    if (!api) return;
    this.runsLoading.set(true);
    try {
      const groups = await api.platformClient.getPipelineApi().getAllPipelineJobGroupsByPipeline(api.toUUID(pipelineId), 1, 15);
      if (this.selected()?.id === pipelineId) this.runs.set(groups.items.map(toRun));
    } catch (err) {
      console.error('Loading runs failed', err);
      this.runs.set([]);
    } finally {
      this.runsLoading.set(false);
    }
  }

  private waitForApi() {
    return new Promise<NonNullable<ReturnType<ZbSessionService['api']>>>((resolve) => {
      const check = () => {
        const api = this.session.api();
        if (api) resolve(api);
        else setTimeout(check, 100);
      };
      check();
    });
  }
}

function toRun(group: PipelineJobAttemptGroup): RunRow {
  const latest = group.attempts?.[group.attempts.length - 1];
  const first = group.attempts?.[0];
  return {
    id: String(group.attemptGroupId),
    status: String(group.status ?? latest?.status ?? ''),
    startedAt: toDate(first?.executionStartTime ?? first?.runDate),
    attempts: group.attemptCount ?? group.attempts?.length ?? 1,
    retried: !!group.retried,
    failure: group.finalFailureCategory ?? errorText(latest?.jobError),
  };
}
