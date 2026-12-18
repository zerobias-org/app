import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import {
  ZB_TABLE_MODE,
  ZbRemoteTableComponent,
  ZbRemoteTableContainerComponent,
  ZbRemoteTableService,
  type ZbRemoteTableConfig,
  ZbResourcePageComponent,
} from '@zerobias-org/ngx-library';
import type { StandardExtended } from '@zerobias-com/platform-sdk';

import { ZbSessionService } from '../../frame/zb-session.service';

/**
 * Standards: the first level of a resource route tree, standards → a standard → its elements → an element.
 *
 * The child routes are named for the resource they show, `:standardId` and `:elementId` (see app.routes.ts), so
 * zb-gen-nav lists them in the app's `resource_map` and the portal can open a standard or an element here.
 *
 *   platformClient.getStandardApi().list(pageNumber, pageSize, standardType, status, search)
 */
@Component({
  selector: 'app-standards',
  imports: [MatTableModule, ZbRemoteTableComponent, ZbResourcePageComponent],
  providers: [ZbRemoteTableService],
  template: `
    <zb-resource-page [useOutlet]="false" [showImageContainer]="false">
      <span title>Standards</span>
      <p description class="lead">
        A resource route tree: <code>standards/:standardId/elements/:elementId</code>. Each param is
        named for its resource type, so the portal can open a standard or an element on these pages.
      </p>

      <div class="table-container">
        <zb-remote-table
          [columns]="displayColumns"
          [columnLabels]="displayColumnLabels"
          [loading]="loading"
          [selectableRows]="false"
          [rowClickEnabled]="true"
          (rowClick)="open($event)"
          searchPageKey="search"
        >
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['name'] }}</th>
            <td mat-cell *matCellDef="let s">{{ s.name }}</td>
          </ng-container>
          <ng-container matColumnDef="code">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['code'] }}</th>
            <td mat-cell *matCellDef="let s"><code>{{ s.code }}</code></td>
          </ng-container>
          <ng-container matColumnDef="standardType">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['standardType'] }}</th>
            <td mat-cell *matCellDef="let s">{{ s.standardType }}</td>
          </ng-container>
          <ng-container matColumnDef="elementCount">
            <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['elementCount'] }}</th>
            <td mat-cell *matCellDef="let s">{{ s.elementCount }}</td>
          </ng-container>
        </zb-remote-table>
      </div>
    </zb-resource-page>
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
    .table-container { flex: 1 1 auto; min-height: 0; padding: 0 var(--zb-spacing-md) var(--zb-spacing-md); }
    .lead { margin: 0; color: var(--zb-secondary-text); }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--zb-primary); }
  `,
})
export class Standards extends ZbRemoteTableContainerComponent {
  private readonly session = inject(ZbSessionService);
  private readonly nav = inject(Router);

  override mode = ZB_TABLE_MODE.COMPONENT;
  override config: ZbRemoteTableConfig = { pageSize: 50, searchParams: ['search'] };
  override displayColumns = ['name', 'code', 'standardType', 'elementCount'];
  override displayColumnLabels: Record<string, string> = {
    name: 'Name',
    code: 'Code',
    standardType: 'Type',
    elementCount: 'Elements',
  };

  constructor(activatedRoute: ActivatedRoute, router: Router, tableService: ZbRemoteTableService) {
    super(activatedRoute, router, tableService);
  }

  override list(): void {
    const api = this.session.api();
    if (!api) return;
    const params = this.tableService.getRequestParams();
    this.loading = true;
    api.platformClient
      .getStandardApi()
      .list(params['pageNumber'], params['pageSize'], undefined, undefined, params['search'] || undefined)
      .then((results) => this.tableService.setData({ items: results.items, count: results.count ?? results.items.length }))
      .catch((err) => {
        console.error('Standards list failed', err);
        this.tableService.setData({ items: [], count: 0 });
      })
      .finally(() => {
        this.loading = false;
      });
  }

  /** A standard's page: `standards/:standardId`. */
  open(standard: StandardExtended): void {
    this.nav.navigate(['/standards', standard.id.toString()]);
  }
}
