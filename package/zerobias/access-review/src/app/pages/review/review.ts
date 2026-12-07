import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ZB_TABLE_MODE,
  ZbRemoteTableComponent,
  ZbRemoteTableContainerComponent,
  ZbRemoteTableService,
  ZbResourceStatusComponent,
  type ZbRemoteTableConfig,
} from '@zerobias-org/ngx-library';

import { ZbSessionService } from '../../frame/zb-session.service';
import { loadAllMembers, searchMembers, TYPE_LABELS, type MemberRow } from '../../core/members';
import { download, ReviewStore, type Decision } from '../../core/review-store';

/**
 * Review: every member of the org (people, service accounts and API keys) with their groups and roles. Mark each one
 * Keep or Flag; the progress shows above the table, and Export writes the whole review as CSV for your evidence.
 *
 * (Not OnPush: the remote table's base class sets plain fields such as `loading`.)
 */
@Component({
  selector: 'app-review',
  imports: [
    DatePipe, MatButtonModule, MatIconModule, MatTableModule, MatTooltipModule,
    ZbRemoteTableComponent, ZbResourceStatusComponent,
  ],
  providers: [ZbRemoteTableService],
  template: `
    <header class="head">
      <div class="titles">
        <h1 class="title">Access review</h1>
        <span class="sub">Started {{ store.cycle().startedAt | date: 'mediumDate' }} · decisions are kept in this browser until you export them</span>
      </div>
      <div class="actions">
        <button mat-stroked-button (click)="onExport()" [disabled]="exporting()" data-testid="btn-export">
          <mat-icon>download</mat-icon>{{ exporting() ? 'Exporting…' : 'Export CSV' }}
        </button>
        @if (confirmReset()) {
          <button mat-flat-button color="warn" (click)="onNewCycle()" data-testid="btn-new-cycle-confirm">Clear all decisions?</button>
          <button mat-button (click)="confirmReset.set(false)">Cancel</button>
        } @else {
          <button mat-stroked-button (click)="confirmReset.set(true)" data-testid="btn-new-cycle"><mat-icon>restart_alt</mat-icon>New review</button>
        }
      </div>
    </header>

    <section class="progress" data-testid="review-progress">
      <div class="track"><div class="done" [style.width.%]="total() ? (store.decided() / total()) * 100 : 0"></div></div>
      <span><b>{{ store.decided() }}</b> of {{ total() }} reviewed</span>
      @if (store.flagged()) { <span class="flagged"><mat-icon>flag</mat-icon>{{ store.flagged() }} flagged</span> }
    </section>

    <div class="table-container">
      <zb-remote-table [columns]="displayColumns" [columnLabels]="displayColumnLabels" [loading]="loading"
                       [selectableRows]="false" [rowClickEnabled]="false" searchPageKey="search">
        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['name'] }}</th>
          <td mat-cell *matCellDef="let m">
            <div class="member">
              @if (m.avatarUrl) { <img class="avatar" [src]="m.avatarUrl" alt="" /> } @else {
                <span class="avatar initials"><mat-icon>{{ m.type === 'USER' ? 'person' : 'smart_toy' }}</mat-icon></span>
              }
              <div class="member-text">
                <span class="name" [attr.data-testid]="'member-' + m.id">{{ m.name }}</span>
                @if (m.email && m.email !== m.name) { <span class="sub">{{ m.email }}</span> }
              </div>
            </div>
          </td>
        </ng-container>

        <ng-container matColumnDef="type">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['type'] }}</th>
          <td mat-cell *matCellDef="let m">
            <span class="zb-chip square dense">{{ typeLabels[m.type] ?? m.type }}</span>
            @if (!m.enabled) { <zb-resource-status label="disabled" [pill]="true"></zb-resource-status> }
          </td>
        </ng-container>

        <ng-container matColumnDef="groups">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['groups'] }}</th>
          <td mat-cell *matCellDef="let m">
            <div class="chips" [matTooltip]="m.groupsText">
              @for (g of m.groups; track g; let i = $index) { @if (i < 3) { <span class="zb-chip square dense">{{ g }}</span> } }
              @if (m.groups.length > 3) { <span class="more">+{{ m.groups.length - 3 }}</span> }
              @if (!m.groups.length) { <span class="sub">none</span> }
            </div>
          </td>
        </ng-container>

        <ng-container matColumnDef="roles">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['roles'] }}</th>
          <td mat-cell *matCellDef="let m">
            <div class="chips" [matTooltip]="m.rolesText">
              @for (r of m.roles; track r; let i = $index) { @if (i < 2) { <span class="zb-chip square dense primary">{{ r }}</span> } }
              @if (m.roles.length > 2) { <span class="more">+{{ m.roles.length - 2 }}</span> }
              @if (!m.roles.length) { <span class="sub">none</span> }
            </div>
          </td>
        </ng-container>


        <ng-container matColumnDef="decision">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['decision'] }}</th>
          <td mat-cell *matCellDef="let m">
            <div class="decision" role="group" [attr.aria-label]="'Decision for ' + m.name">
              <button type="button" class="pick keep" [class.on]="store.cycle().decisions[m.id]?.decision === 'keep'"
                      (click)="onDecide(m, 'keep')" [attr.aria-pressed]="store.cycle().decisions[m.id]?.decision === 'keep'"
                      [attr.data-testid]="'keep-' + m.id"><mat-icon>check</mat-icon>Keep</button>
              <button type="button" class="pick flag" [class.on]="store.cycle().decisions[m.id]?.decision === 'flag'"
                      (click)="onDecide(m, 'flag')" [attr.aria-pressed]="store.cycle().decisions[m.id]?.decision === 'flag'"
                      [attr.data-testid]="'flag-' + m.id"><mat-icon>flag</mat-icon>Flag</button>
            </div>
          </td>
        </ng-container>
      </zb-remote-table>
    </div>
  `,
  styles: `
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-md);
      box-sizing: border-box; padding: var(--zb-spacing-md);
    }
    .head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: var(--zb-spacing-sm); }
    .titles { display: flex; flex-direction: column; }
    .title { margin: 0; font-size: 22px; font-weight: 600; }
    .sub { font-size: 12px; color: var(--zb-secondary-text); }
    .actions { display: flex; gap: var(--zb-spacing-sm); flex-wrap: wrap; }

    .progress { display: flex; align-items: center; gap: var(--zb-spacing-md); font-size: 13px; }
    .track { flex: 0 1 320px; height: 8px; border-radius: 4px; background: var(--zb-divider); overflow: hidden; }
    .done { height: 100%; background: var(--zb-primary); transition: width 200ms; }
    .flagged { display: inline-flex; align-items: center; gap: 2px; color: var(--zb-color-warning); }
    .flagged mat-icon { font-size: 18px; width: 18px; height: 18px; }

    .table-container { flex: 1 1 auto; min-height: 400px; display: flex; flex-direction: column; }
    .member { display: flex; align-items: center; gap: var(--zb-spacing-sm); min-width: 0; }
    .avatar { flex: none; width: 28px; height: 28px; border-radius: 50%; object-fit: cover; }
    .initials { display: grid; place-items: center; background: var(--zb-background-card-dark, var(--zb-divider)); color: var(--zb-secondary-text); }
    .member-text { display: flex; flex-direction: column; min-width: 0; }
    .name { font-weight: 500; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
    .more { font-size: 12px; color: var(--zb-secondary-text); }

    .decision { display: inline-flex; border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); overflow: hidden; }
    .pick {
      display: inline-flex; align-items: center; gap: 2px; height: 28px; padding: 0 10px; border: 0;
      background: transparent; color: var(--zb-secondary-text); font: inherit; font-size: 12px; cursor: pointer;
    }
    .pick + .pick { border-left: 1px solid var(--zb-divider); }
    .pick mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .pick.keep.on { background: var(--zb-color-success); color: var(--zb-background); }
    .pick.flag.on { background: var(--zb-color-warning); color: var(--zb-background); }
  `,
})
export class ReviewPage extends ZbRemoteTableContainerComponent {
  private readonly session = inject(ZbSessionService);
  protected readonly store = inject(ReviewStore);

  protected readonly typeLabels = TYPE_LABELS;
  protected readonly total = signal(0);
  protected readonly exporting = signal(false);
  protected readonly confirmReset = signal(false);

  override mode = ZB_TABLE_MODE.COMPONENT;
  override config: ZbRemoteTableConfig = { pageSize: 50, searchParams: ['search'] };
  override displayColumns = ['name', 'type', 'groups', 'roles', 'decision'];
  override displayColumnLabels: Record<string, string> = {
    name: 'Member',
    type: 'Type',
    groups: 'Groups',
    roles: 'Roles',
    decision: 'Decision',
  };

  // The base needs these three through super(), so they can't move to inject().
  constructor(activatedRoute: ActivatedRoute, router: Router, tableService: ZbRemoteTableService) {
    super(activatedRoute, router, tableService);
  }

  override list(): void {
    const api = this.session.api();
    const orgId = this.orgId();
    if (!api || !orgId) return;
    const params = this.tableService.getRequestParams();

    this.loading = true;
    searchMembers(api, orgId, params['search'], params['pageNumber'], params['pageSize'])
      .then(({ items, count }) => {
        if (!params['search']) this.total.set(count);
        this.tableService.setData({ items, count });
      })
      .catch((err) => {
        console.error('Listing members failed', err);
        this.tableService.setData({ items: [], count: 0 });
      })
      .finally(() => {
        this.loading = false;
      });
  }

  /** Clicking the decision a member already has clears it. */
  onDecide(member: MemberRow, decision: Decision): void {
    if (this.store.cycle().decisions[member.id]?.decision === decision) this.store.clear(member.id);
    else this.store.decide(member.id, decision);
  }

  onNewCycle(): void {
    this.store.startNewCycle();
    this.confirmReset.set(false);
  }

  async onExport(): Promise<void> {
    const api = this.session.api();
    const orgId = this.orgId();
    if (!api || !orgId) return;
    this.exporting.set(true);
    try {
      const members = await loadAllMembers(api, orgId);
      const org = (this.session.org() as unknown as { name?: string } | undefined)?.name ?? 'org';
      download(`access-review-${slug(org)}-${new Date().toISOString().slice(0, 10)}.csv`, this.store.toCsv(members));
    } catch (err) {
      console.error('Export failed', err);
    } finally {
      this.exporting.set(false);
    }
  }

  private orgId(): string | null {
    const org = this.session.org() as unknown as { id?: unknown } | undefined;
    return org?.id ? String(org.id) : null;
  }
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'org';
}
