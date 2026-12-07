import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ZbDonutComponent, ZbEmptyStateContainerComponent, ZbSimplePanelComponent } from '@zerobias-org/ngx-library';

import { ZbSessionService } from '../../frame/zb-session.service';
import { loadAllMembers, TYPE_LABELS, type MemberRow } from '../../core/members';
import { ReviewStore } from '../../core/review-store';

/** Chart colors only; text uses the theme. */
const COLORS = { keep: '#43a047', flag: '#fb8c00', open: '#90a4ae' };
const TOP_ROLES = 8;

/**
 * Summary: who has access, at a glance, and how far this review has got. Counts by member type, members who are
 * disabled or in no group, the roles most members hold, and the flagged members with who flagged them.
 */
@Component({
  selector: 'app-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, ZbDonutComponent, ZbEmptyStateContainerComponent, ZbSimplePanelComponent],
  template: `
    <header class="head">
      <h1 class="title">Summary</h1>
      <button mat-stroked-button (click)="load()" [disabled]="loading()" data-testid="summary-refresh"><mat-icon>refresh</mat-icon>Refresh</button>
    </header>

    @if (error(); as e) { <section class="load-error" data-testid="summary-error">{{ e }}</section> }

    @if (loading() && !members().length) {
      <zb-empty-state-container [loading]="true" [fill]="true"></zb-empty-state-container>
    } @else if (members().length) {
      <section class="tiles" data-testid="summary-tiles">
        <div class="tile"><span class="tile-value">{{ members().length }}</span><span class="tile-label">Members</span></div>
        @for (t of typeCounts(); track t.type) {
          <div class="tile" [attr.data-testid]="'tile-' + t.type"><span class="tile-value">{{ t.count }}</span><span class="tile-label">{{ t.label }}</span></div>
        }
        <div class="tile warn" data-testid="tile-disabled"><span class="tile-value">{{ disabled() }}</span><span class="tile-label">Disabled</span></div>
        <div class="tile warn" data-testid="tile-no-groups"><span class="tile-value">{{ noGroups() }}</span><span class="tile-label">In no group</span></div>
      </section>

      <div class="cols">
        <zb-simple-panel title="This review" mode="flat" [showHeader]="true">
          <div class="donut">
            <zb-donut [data]="progress()" [showLegend]="false" [size]="160" centerMode="stacked"
                      [centerMain]="percent() + '%'" centerSub="reviewed"></zb-donut>
            <ul class="legend">
              @for (d of progress(); track d.label) { <li><span class="swatch" [style.background]="d.color"></span>{{ d.label }}<b>{{ d.value }}</b></li> }
            </ul>
          </div>
          <p class="started">Started {{ store.cycle().startedAt | date: 'mediumDate' }} · <a routerLink="/review">Continue reviewing</a></p>
        </zb-simple-panel>

        <zb-simple-panel [title]="'Flagged (' + flagged().length + ')'" mode="flat" [showHeader]="true" data-testid="summary-flagged">
          @if (flagged().length) {
            <ul class="list">
              @for (f of flagged(); track f.member.id) {
                <li class="item">
                  <mat-icon class="flag-icon">flag</mat-icon>
                  <div class="item-text">
                    <span class="item-name">{{ f.member.name }}</span>
                    <span class="sub">{{ typeLabels[f.member.type] ?? f.member.type }} · {{ f.member.roles.length }} role{{ f.member.roles.length === 1 ? '' : 's' }}</span>
                  </div>
                  <span class="sub when">{{ f.by }} · {{ f.at | date: 'MMM d' }}</span>
                </li>
              }
            </ul>
          } @else {
            <p class="none">Nothing flagged yet.</p>
          }
        </zb-simple-panel>

        <zb-simple-panel title="Most held roles" mode="flat" [showHeader]="true" data-testid="summary-roles">
          @if (roles().length) {
            <ul class="bars">
              @for (r of roles(); track r.name) {
                <li><span class="bar-label">{{ r.name }}</span><span class="bar"><span class="bar-fill" [style.width.%]="r.pct"></span></span><b>{{ r.count }}</b></li>
              }
            </ul>
          } @else {
            <p class="none">No member holds a role.</p>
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
    .head { display: flex; align-items: center; justify-content: space-between; }
    .title { margin: 0; font-size: 22px; font-weight: 600; }
    .sub { font-size: 12px; color: var(--zb-secondary-text); }
    .load-error {
      padding: var(--zb-spacing-sm) var(--zb-spacing-md); border-left: 4px solid var(--zb-color-error);
      border-radius: var(--zb-radius-md); background: var(--zb-background-card); color: var(--zb-text);
    }
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--zb-spacing-sm); }
    .tile {
      display: flex; flex-direction: column; gap: 2px; padding: var(--zb-spacing-sm) var(--zb-spacing-md);
      border: 1px solid var(--zb-divider); border-left: 4px solid var(--zb-primary); border-radius: var(--zb-radius-md);
      background: var(--zb-background-card);
    }
    .tile.warn { border-left-color: var(--zb-color-warning); }
    .tile-value { font-size: 26px; font-weight: 500; line-height: 1.2; color: var(--zb-text); }
    .tile-label { font-size: 13px; color: var(--zb-text); }

    .cols { display: grid; grid-template-columns: minmax(280px, 340px) minmax(0, 1fr) minmax(0, 1fr); gap: var(--zb-spacing-md); align-items: start; }
    @media (max-width: 1100px) { .cols { grid-template-columns: 1fr; } }
    .donut { display: flex; align-items: center; justify-content: center; gap: var(--zb-spacing-md); padding: var(--zb-spacing-md); flex-wrap: wrap; }
    .legend { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
    .legend li { display: flex; align-items: center; gap: var(--zb-spacing-xs); }
    .legend b { margin-left: auto; padding-left: var(--zb-spacing-sm); }
    .swatch { width: 10px; height: 10px; border-radius: 2px; }
    .started { margin: 0; padding: 0 var(--zb-spacing-md) var(--zb-spacing-md); font-size: 12px; color: var(--zb-secondary-text); }
    .started a { color: var(--zb-primary); }

    .list { list-style: none; margin: 0; padding: 0 var(--zb-spacing-md); }
    .item { display: flex; align-items: flex-start; gap: var(--zb-spacing-sm); padding: var(--zb-spacing-sm) 0; }
    .item + .item { border-top: 1px solid var(--zb-divider); }
    .item-text { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; }
    .item-name { font-weight: 500; }
    .flag-icon { flex: none; color: var(--zb-color-warning); }
    .when { flex: none; white-space: nowrap; }
    .none { margin: 0; padding: var(--zb-spacing-md); color: var(--zb-secondary-text); }

    .bars { list-style: none; margin: 0; padding: var(--zb-spacing-sm) var(--zb-spacing-md); display: flex; flex-direction: column; gap: 8px; font-size: 13px; }
    .bars li { display: grid; grid-template-columns: minmax(0, 1fr) 120px 32px; align-items: center; gap: var(--zb-spacing-sm); }
    .bar-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar { height: 8px; border-radius: 4px; background: var(--zb-divider); overflow: hidden; }
    .bar-fill { display: block; height: 100%; background: var(--zb-primary); }
    .bars b { text-align: right; }
  `,
})
export class SummaryPage {
  private readonly session = inject(ZbSessionService);
  protected readonly store = inject(ReviewStore);
  protected readonly typeLabels = TYPE_LABELS;

  protected readonly members = signal<MemberRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly typeCounts = computed(() =>
    Object.keys(TYPE_LABELS)
      .map((type) => ({ type, label: `${TYPE_LABELS[type]}s`, count: this.members().filter((m) => m.type === type).length }))
      .filter((t) => t.count > 0),
  );
  protected readonly disabled = computed(() => this.members().filter((m) => !m.enabled).length);
  protected readonly noGroups = computed(() => this.members().filter((m) => !m.groups.length).length);

  /** Decisions for members who are still in the org (a removed member's decision doesn't count). */
  private readonly decisions = computed(() => {
    const ids = new Set(this.members().map((m) => m.id));
    return Object.entries(this.store.cycle().decisions).filter(([id]) => ids.has(id));
  });
  protected readonly progress = computed(() => {
    const kept = this.decisions().filter(([, d]) => d.decision === 'keep').length;
    const flagged = this.decisions().filter(([, d]) => d.decision === 'flag').length;
    return [
      { label: 'Kept', value: kept, color: COLORS.keep },
      { label: 'Flagged', value: flagged, color: COLORS.flag },
      { label: 'Not reviewed', value: this.members().length - kept - flagged, color: COLORS.open },
    ];
  });
  protected readonly percent = computed(() =>
    this.members().length ? Math.round((this.decisions().length / this.members().length) * 100) : 0,
  );
  protected readonly flagged = computed(() => {
    const byId = new Map(this.members().map((m) => [m.id, m]));
    return this.decisions()
      .filter(([, d]) => d.decision === 'flag')
      .map(([id, d]) => ({ member: byId.get(id)!, by: d.by, at: d.at }));
  });
  protected readonly roles = computed(() => {
    const counts = new Map<string, number>();
    for (const m of this.members()) for (const r of m.roles) counts.set(r, (counts.get(r) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_ROLES);
    const max = top[0]?.[1] ?? 1;
    return top.map(([name, count]) => ({ name, count, pct: (count / max) * 100 }));
  });

  constructor() {
    effect(() => {
      const api = this.session.api();
      const org = this.session.org();
      if (api && org) untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const api = this.session.api();
    const org = this.session.org() as unknown as { id?: unknown } | undefined;
    if (!api || !org?.id) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      this.members.set(await loadAllMembers(api, String(org.id)));
    } catch (err) {
      console.error('Loading members failed', err);
      this.error.set('The members could not be loaded. Try Refresh.');
    } finally {
      this.loading.set(false);
    }
  }
}
