import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';
import type { ZerobiasClientApi } from '@zerobias-com/zerobias-client';

import { ZbSessionService } from '../../frame/zb-session.service';

/** The task statuses the rollup can show, in the order they show. */
export type Status = 'done' | 'awaiting_approval' | 'in_progress';

export interface StatusInfo {
  id: Status;
  label: string;
  /** The tile's caption. */
  caption: string;
  /** The CSS colour of its bar segment and dot. */
  color: string;
}

export const STATUSES: readonly StatusInfo[] = [
  { id: 'done', label: 'Done', caption: 'done', color: 'var(--zb-color-success)' },
  { id: 'awaiting_approval', label: 'Awaiting approval', caption: 'awaiting approval', color: 'var(--zb-color-warning)' },
  { id: 'in_progress', label: 'In progress', caption: 'in progress', color: 'var(--zb-color-info)' },
];

/** A task, flattened to what the rollup shows. */
export interface RollupTask {
  id: string;
  code: string;
  name: string;
  status: Status;
  board: string;
  assignee: string;
  /** The assignee's picture, if they have one. */
  avatar: string | null;
  /** Up to two initials, for when there is no picture. */
  initials: string;
  /** Its last update: when it was done, or last moved for the open ones. */
  updated: Date;
}

/** A bar segment: one status's tasks in a group, as a share of the group. */
export interface Segment {
  status: StatusInfo;
  count: number;
  share: number;
}

/** A group in a breakdown: its name, how many tasks, its share of the biggest group (the bar) and its segments. */
export interface Group {
  name: string;
  count: number;
  share: number;
  segments: Segment[];
}

export type Preset = 'this-week' | 'last-week' | 'this-month' | 'last-30';

const PAGE_SIZE = 100;
const MAX_PAGES = 30;
const DAY = 24 * 60 * 60 * 1000;

/** Midnight (local) of the given day. */
function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** The [from, to] days (inclusive) of a preset; weeks start on Monday. */
export function presetRange(preset: Preset, today = new Date()): { from: Date; to: Date } {
  const day = startOfDay(today);
  const monday = new Date(day.getTime() - ((day.getDay() + 6) % 7) * DAY);
  switch (preset) {
    case 'last-week':
      return { from: new Date(monday.getTime() - 7 * DAY), to: new Date(monday.getTime() - DAY) };
    case 'this-month':
      return { from: new Date(day.getFullYear(), day.getMonth(), 1), to: day };
    case 'last-30':
      return { from: new Date(day.getTime() - 29 * DAY), to: day };
    default:
      return { from: monday, to: day };
  }
}

/** yyyy-mm-dd for a date input. */
function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A yyyy-mm-dd date input value as local midnight. */
function parseDay(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

/** Up to two initials of a name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

/** Counts by key, biggest first, each split into status segments (in STATUSES order). */
export function groupBy(tasks: readonly RollupTask[], key: (t: RollupTask) => string): Group[] {
  const groups = new Map<string, Map<Status, number>>();
  for (const t of tasks) {
    const g = groups.get(key(t)) ?? new Map<Status, number>();
    g.set(t.status, (g.get(t.status) ?? 0) + 1);
    groups.set(key(t), g);
  }
  const totals = [...groups.entries()].map(([name, g]) => ({ name, g, count: [...g.values()].reduce((a, b) => a + b, 0) }));
  const max = Math.max(1, ...totals.map((t) => t.count));
  return totals
    .map(({ name, g, count }) => ({
      name,
      count,
      share: count / max,
      segments: STATUSES.filter((s) => g.has(s.id)).map((s) => ({ status: s, count: g.get(s.id)!, share: g.get(s.id)! / count })),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Every task in one of `statuses` last updated in [from, to] (inclusive days). The search sorts by last update, newest
 * first, so it stops at the first page that reaches before `from`. For done tasks the last update stands in for when
 * they were done.
 */
export async function loadTasks(api: ZerobiasClientApi, statuses: readonly Status[], from: Date, to: Date): Promise<RollupTask[]> {
  const end = new Date(to.getTime() + DAY);
  const out: RollupTask[] = [];
  const taskApi = api.portalClient.getTaskApi();
  const sort = { active: 'updated', direction: 'desc' } as Parameters<typeof taskApi.search>[3];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await taskApi.search({ statuses: [...statuses] }, page, PAGE_SIZE, sort);
    const items = res.items ?? [];
    let reachedStart = false;
    for (const t of items) {
      const updated = new Date(String(t.updated));
      if (updated < from) {
        reachedStart = true;
        continue;
      }
      if (updated >= end || !statuses.includes(t.status as Status)) continue;
      out.push({
        id: String(t.id),
        code: t.code,
        name: t.name,
        status: t.status as Status,
        board: t.board?.name ?? 'No board',
        assignee: t.assigned?.contactName ?? 'Unassigned',
        // Teams come with a relative icon path that only the portal serves; use their initials instead.
        avatar: /^https?:\/\//.test(String(t.assigned?.imageUrl ?? '')) ? String(t.assigned!.imageUrl) : null,
        initials: initialsOf(t.assigned?.contactName ?? '?'),
        updated,
      });
    }
    if (reachedStart || items.length < PAGE_SIZE) break;
  }
  return out;
}

/**
 * Rollup: the tasks done in a date range (this week by default), by person, board and day. In progress and awaiting
 * approval can be added alongside.
 */
@Component({
  selector: 'app-rollup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    ZbEmptyStateContainerComponent,
  ],
  template: `
    <header class="head">
      <h1 class="title">Rollup</h1>
      <div class="controls">
        <mat-button-toggle-group [value]="preset()" (change)="onPreset($event.value)" hideSingleSelectionIndicator
          aria-label="Range" data-testid="rollup-presets">
          <mat-button-toggle value="this-week">This week</mat-button-toggle>
          <mat-button-toggle value="last-week">Last week</mat-button-toggle>
          <mat-button-toggle value="this-month">This month</mat-button-toggle>
          <mat-button-toggle value="last-30">Last 30 days</mat-button-toggle>
        </mat-button-toggle-group>
        <label class="date">From
          <input type="date" [value]="fromValue()" (change)="onFrom($any($event.target).value)" data-testid="rollup-from" />
        </label>
        <label class="date">To
          <input type="date" [value]="toValue()" (change)="onTo($any($event.target).value)" data-testid="rollup-to" />
        </label>
        <button mat-icon-button type="button" (click)="reload()" aria-label="Refresh" [disabled]="loading()">
          <mat-icon>refresh</mat-icon>
        </button>
      </div>
    </header>

    <div class="filters">
      <mat-button-toggle-group multiple [value]="statuses()" (change)="onStatuses($event.value)"
        hideMultipleSelectionIndicator aria-label="Statuses" data-testid="rollup-statuses">
        @for (s of allStatuses; track s.id) {
          <mat-button-toggle [value]="s.id">
            <span class="dot" [style.background]="s.color"></span>{{ s.label }}
          </mat-button-toggle>
        }
      </mat-button-toggle-group>
      <mat-select class="people" [value]="people()" (selectionChange)="people.set($event.value)" multiple
        [placeholder]="personLabel() + ': everyone'" [aria-label]="personLabel()" data-testid="rollup-people">
        @for (p of everyone(); track p.name) {
          <mat-option [value]="p.name">
            <span class="who">
              @if (p.avatar) {
                <img class="avatar" [src]="p.avatar" alt="" />
              } @else {
                <span class="avatar initials">{{ p.initials }}</span>
              }
              {{ p.name }}
            </span>
          </mat-option>
        }
      </mat-select>
      @if (people().length) {
        <button mat-icon-button type="button" (click)="people.set([])" [attr.aria-label]="'Clear ' + personLabel()">
          <mat-icon>filter_alt_off</mat-icon>
        </button>
      }
    </div>

    <div class="progress">
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
    </div>

    @if (error(); as err) {
      <p class="error" data-testid="rollup-error">{{ err }}</p>
    } @else if (!loading() && tasks().length === 0) {
      <zb-empty-state-container class="empty" [fill]="true" data-testid="rollup-empty">
        <span class="empty-title">No tasks in this range</span>
        <span class="empty-hint">Try a wider range or another status.</span>
      </zb-empty-state-container>
    } @else if (tasks().length) {
      <section class="tiles">
        @for (s of tiles(); track s.status.id) {
          <div class="tile" animate.enter="enter" animate.leave="leave" [attr.data-testid]="'rollup-total-' + s.status.id">
            <span class="value">{{ s.count }}</span>
            <span class="label"><span class="dot" [style.background]="s.status.color"></span>{{ s.status.caption }}</span>
          </div>
        }
        <div class="tile">
          <span class="value">{{ byPerson().length }}</span><span class="label">people</span>
        </div>
        <div class="tile">
          <span class="value">{{ byBoard().length }}</span><span class="label">boards</span>
        </div>
        <div class="tile">
          <span class="value">{{ perDay() }}</span><span class="label">done per working day</span>
        </div>
      </section>

      <section class="breakdowns">
        @for (b of breakdowns(); track b.title) {
          <div class="card">
            <h2>{{ b.title }}</h2>
            @for (g of b.groups; track g.name) {
              <div class="row" animate.enter="enter" [title]="g.name + ': ' + g.count">
                <span class="name">{{ g.name }}</span>
                <span class="bar">
                  <span class="fill" [style.width.%]="g.share * 100">
                    @for (seg of g.segments; track seg.status.id) {
                      <span class="seg" [style.flex-grow]="seg.share" [style.background]="seg.status.color"
                        [title]="seg.status.label + ': ' + seg.count"></span>
                    }
                  </span>
                </span>
                <span class="count">{{ g.count }}</span>
              </div>
            }
          </div>
        }
      </section>

      <section class="card list">
        <h2>Tasks</h2>
        <table data-testid="rollup-table">
          <thead>
            <tr><th>Code</th><th>Task</th><th>Status</th><th>Board</th><th>{{ personLabel() }}</th><th>Updated</th></tr>
          </thead>
          <tbody>
            @for (t of tasks(); track t.id) {
              <tr animate.enter="enter" animate.leave="leave">
                <td class="code">{{ t.code }}</td>
                <td>{{ t.name }}</td>
                <td class="status">
                  <span class="who"><span class="dot" [style.background]="statusInfo[t.status].color"></span>{{ statusInfo[t.status].label }}</span>
                </td>
                <td>{{ t.board }}</td>
                <td>
                  <span class="who">
                    @if (t.avatar) {
                      <img class="avatar" [src]="t.avatar" alt="" />
                    } @else {
                      <span class="avatar initials">{{ t.initials }}</span>
                    }
                    {{ t.assignee }}
                  </span>
                </td>
                <td class="when">{{ t.updated.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-md);
      box-sizing: border-box; padding: var(--zb-spacing-md); overflow: auto;
    }
    .head { display: flex; align-items: center; gap: var(--zb-spacing-md); flex-wrap: wrap; }
    .title { margin: 0; font-size: 22px; font-weight: 600; flex: 1 1 auto; }
    .controls, .filters { display: flex; align-items: center; gap: var(--zb-spacing-sm); flex-wrap: wrap; }
    .progress { height: 4px; margin: calc(-1 * var(--zb-spacing-sm)) 0; }
    .date { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--zb-secondary-text); }
    .date input {
      height: 36px; box-sizing: border-box; padding: 0 8px; border: 1px solid var(--zb-divider);
      border-radius: var(--zb-radius-sm); background: transparent; color: var(--zb-text); font: inherit;
    }
    .people {
      width: 240px; height: 36px; box-sizing: border-box; padding: 0 8px; display: flex; align-items: center;
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-sm); font-size: 13px;
    }
    .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; flex: none; }
    .who { display: inline-flex; align-items: center; gap: 8px; }
    .who .dot { margin-right: 0; }
    .avatar { width: 16px; height: 16px; border-radius: 50%; flex: none; object-fit: cover; }
    .avatar.initials {
      display: inline-flex; align-items: center; justify-content: center; font-size: 7px; font-weight: 600;
      background: var(--zb-primary); color: var(--zb-background-card);
    }
    .error { color: var(--zb-color-error); }
    .empty { margin: 0; }
    .empty-title { font-weight: 600; color: var(--zb-text); }
    .empty-hint { font-size: 13px; color: var(--zb-secondary-text); }
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--zb-spacing-md); }
    .tile, .card {
      background: var(--zb-background-card); border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md);
      padding: var(--zb-spacing-md);
    }
    .tile { display: flex; flex-direction: column; gap: 4px; }
    .tile .value { font-size: 32px; font-weight: 600; color: var(--zb-text); line-height: 1.1; }
    .tile .label { display: flex; align-items: center; font-size: 13px; color: var(--zb-secondary-text); }
    .breakdowns { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: var(--zb-spacing-md); }
    h2 { margin: 0 0 var(--zb-spacing-sm); font-size: 15px; font-weight: 600; }
    .row { display: grid; grid-template-columns: minmax(0, 180px) 1fr 40px; align-items: center; gap: var(--zb-spacing-sm); padding: 4px 0; }
    .row .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
    .row .bar { height: 8px; border-radius: 4px; background: var(--zb-divider); overflow: hidden; }
    .row .fill { display: flex; gap: 2px; height: 100%; border-radius: 4px; overflow: hidden; transition: width 400ms ease; }
    .row .seg { flex-basis: 0; height: 100%; transition: flex-grow 400ms ease; }
    .row .count { text-align: right; font-variant-numeric: tabular-nums; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align: left; font-weight: 600; color: var(--zb-secondary-text); padding: 8px; border-bottom: 1px solid var(--zb-divider); }
    td { padding: 8px; border-bottom: 1px solid var(--zb-divider); }
    td.code, td.status, td.when { white-space: nowrap; }
    td.code { color: var(--zb-secondary-text); }

    .enter { animation: rollup-enter 320ms ease-out both; }
    .leave { animation: rollup-leave 200ms ease-in both; }
    @keyframes rollup-enter { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    @keyframes rollup-leave { from { opacity: 1; } to { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .enter, .leave { animation: none; }
      .row .fill, .row .seg { transition: none; }
    }
  `,
})
export class RollupPage {
  private readonly session = inject(ZbSessionService);

  readonly allStatuses = STATUSES;
  readonly statusInfo = Object.fromEntries(STATUSES.map((s) => [s.id, s])) as Record<Status, StatusInfo>;

  readonly preset = signal<Preset | null>('this-week');
  readonly from = signal(presetRange('this-week').from);
  readonly to = signal(presetRange('this-week').to);
  readonly fromValue = computed(() => isoDay(this.from()));
  readonly toValue = computed(() => isoDay(this.to()));
  /** The statuses shown; Done by default, never none. */
  readonly statuses = signal<Status[]>(['done']);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly allTasks = signal<RollupTask[]>([]);
  /** The people filter: the people picked (none picked = everyone). */
  readonly people = signal<string[]>([]);
  /** "Done by" while only done tasks show; the open ones aren't done by anyone yet. */
  readonly personLabel = computed(() => (this.statuses().length === 1 && this.statuses()[0] === 'done' ? 'Done by' : 'Assigned to'));
  /** Everyone with a task in the range, A to Z, for the filter. */
  readonly everyone = computed(() => {
    const byName = new Map<string, RollupTask>();
    for (const t of this.allTasks()) {
      if (!byName.has(t.assignee) || (!byName.get(t.assignee)!.avatar && t.avatar)) byName.set(t.assignee, t);
    }
    return [...byName.values()]
      .map((t) => ({ name: t.assignee, avatar: t.avatar, initials: t.initials }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  readonly tasks = computed(() => {
    const picked = new Set(this.people());
    const shown = new Set(this.statuses());
    return this.allTasks().filter((t) => shown.has(t.status) && (!picked.size || picked.has(t.assignee)));
  });

  /** One tile per status shown, in STATUSES order. */
  readonly tiles = computed(() =>
    STATUSES.filter((s) => this.statuses().includes(s.id)).map((status) => ({
      status,
      count: this.tasks().filter((t) => t.status === status.id).length,
    })),
  );
  readonly byBoard = computed(() => groupBy(this.tasks(), (t) => t.board));
  readonly byPerson = computed(() => groupBy(this.tasks(), (t) => t.assignee));
  readonly byDay = computed(() =>
    groupBy(this.tasks(), (t) => t.updated.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })),
  );
  readonly breakdowns = computed(() => [
    { title: 'By person', groups: this.byPerson() },
    { title: 'By board', groups: this.byBoard() },
    { title: 'By day', groups: this.byDay() },
  ]);
  /** Done tasks per weekday in the range (at least one day). */
  readonly perDay = computed(() => {
    let days = 0;
    for (let d = this.from().getTime(); d <= this.to().getTime(); d += DAY) {
      const wd = new Date(d).getDay();
      if (wd !== 0 && wd !== 6) days++;
    }
    return (this.tasks().filter((t) => t.status === 'done').length / Math.max(1, days)).toFixed(1);
  });

  private requestId = 0;

  constructor() {
    // Load every status the rollup knows, once per range: toggling a status then only filters, so it animates in.
    effect(() => {
      const api = this.session.api();
      const from = this.from();
      const to = this.to();
      if (api) void this.load(api, from, to);
    });
  }

  onPreset(preset: Preset): void {
    const range = presetRange(preset);
    this.preset.set(preset);
    this.from.set(range.from);
    this.to.set(range.to);
  }

  onFrom(value: string): void {
    const d = parseDay(value);
    if (d) {
      this.preset.set(null);
      this.from.set(d);
    }
  }

  onTo(value: string): void {
    const d = parseDay(value);
    if (d) {
      this.preset.set(null);
      this.to.set(d);
    }
  }

  onStatuses(value: Status[]): void {
    // Keep at least one status: unticking the last one leaves it on.
    this.statuses.set(value.length ? STATUSES.filter((s) => value.includes(s.id)).map((s) => s.id) : [...this.statuses()]);
  }

  reload(): void {
    const api = this.session.api();
    if (api) void this.load(api, this.from(), this.to());
  }

  private async load(api: ZerobiasClientApi, from: Date, to: Date): Promise<void> {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set(null);
    try {
      const tasks = await loadTasks(api, STATUSES.map((s) => s.id), from, to);
      if (id === this.requestId) this.allTasks.set(tasks);
    } catch (err) {
      if (id === this.requestId) {
        const e = err as { message?: string };
        this.error.set(`Couldn't load tasks: ${e?.message ?? String(err)}`);
        this.allTasks.set([]);
      }
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }
}
