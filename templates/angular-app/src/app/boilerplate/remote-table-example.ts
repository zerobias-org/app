import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import {
  ZB_TABLE_MODE,
  ZbRemoteTableComponent,
  ZbRemoteTableContainerComponent,
  ZbRemoteTableHeaderComponent,
  ZbRemoteTableService,
  ZbResourceStatusComponent,
  type ZbRemoteTableConfig,
} from '@zerobias-org/ngx-library';
import type { SearchProductBody } from '@zerobias-com/portal-sdk';

import { ZbSessionService } from '../frame/zb-session.service';
import type { RemoteTableColumnOptions } from './remote-table-column-options';

/**
 * Remote table: `zb-remote-table` over a server-paged, sortable, filterable endpoint (the product catalog, there in
 * every org). Two calls work together:
 *
 *   portalClient.getProductApi().searchProductsOptions()  which columns the server can sort and filter, and by what
 *   portalClient.getProductApi().search(body, page, size, sort)  one page of rows
 *
 * ngx-library does the mechanics: extend `ZbRemoteTableContainerComponent` and provide `ZbRemoteTableService`. The
 * base calls `list()` on start and on every sort, filter, search or page change; `list()` reads the table's request,
 * calls the SDK and hands the page to `setData()`.
 *
 * (Not OnPush: the container base sets plain fields such as `loading`.)
 */
@Component({
  selector: 'app-remote-table-example',
  imports: [MatTableModule, ZbRemoteTableComponent, ZbRemoteTableHeaderComponent, ZbResourceStatusComponent],
  providers: [ZbRemoteTableService],
  template: `
    <section class="intro" data-testid="remote-table-intro">
      <h1>Remote table</h1>
      <p class="lead">
        The product catalog, paged, sorted, filtered and searched on the server. Scroll the table to load the next
        page; use the column headers and the search box.
      </p>
      <details>
        <summary>How it works</summary>
        <ol>
          <li>The page extends <code>ZbRemoteTableContainerComponent</code> and provides
            <code>ZbRemoteTableService</code>. The base calls <code>list()</code> on start and on every table change.</li>
          <li><code>list()</code> reads <code>tableService.getRequestParams()</code> (page, size, sort, search,
            filters), calls <code>getProductApi().search(...)</code> and passes the page to
            <code>tableService.setData(&#123; items, count, getColumnOptions &#125;)</code>.</li>
          <li><code>getColumnOptions</code> calls <code>searchProductsOptions()</code>: the server says which columns can
            be sorted and filtered, and <code>zb-remote-table-header</code> shows those controls. Nothing here hardcodes
            them.</li>
          <li><code>config</code> maps table state to the request: <code>searchParams</code> for the search box,
            <code>filterParams</code> / <code>arrayParams</code> for filters (the <code>status</code> column filters
            into the body's <code>statuses</code> array).</li>
          <li>Mode: <code>COMPONENT</code> keeps the table state in the component. <code>URL</code> mode keeps it in the
            query string instead, so a reload or a shared link keeps the sort and filters.</li>
        </ol>
        <p>The source is <code>src/app/boilerplate/remote-table-example.ts</code>.</p>
      </details>
    </section>

    <div class="table-container">
      <zb-remote-table
        [columns]="displayColumns"
        [columnLabels]="displayColumnLabels"
        [loading]="loading"
        [selectableRows]="false"
        [rowClickEnabled]="false"
        searchPageKey="search"
      >
        <ng-container matColumnDef="imageUrl">
          <th mat-header-cell *matHeaderCellDef class="logo-col">{{ displayColumnLabels['imageUrl'] }}</th>
          <td mat-cell *matCellDef="let p">
            @if (p.imageUrl) {
              <img class="logo" [src]="p.imageUrl.toString()" [alt]="p.name" />
            }
          </td>
        </ng-container>

        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef>
            <zb-remote-table-header columnKey="name">
              <span>{{ displayColumnLabels['name'] }}</span>
            </zb-remote-table-header>
          </th>
          <td mat-cell *matCellDef="let p">{{ p.name }}</td>
        </ng-container>

        <ng-container matColumnDef="code">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['code'] }}</th>
          <td mat-cell *matCellDef="let p"><code>{{ p.code }}</code></td>
        </ng-container>

        <ng-container matColumnDef="status">
          <th mat-header-cell *matHeaderCellDef>
            <zb-remote-table-header columnKey="status">
              <span>{{ displayColumnLabels['status'] }}</span>
            </zb-remote-table-header>
          </th>
          <td mat-cell *matCellDef="let p">
            <zb-resource-status [label]="p.status" [pill]="true"></zb-resource-status>
          </td>
        </ng-container>
      </zb-remote-table>
    </div>
  `,
  styles: `
    /*
     * zb-remote-table scrolls inside itself (infinite scroll), so it needs a bounded height: the page is a column and
     * the table's box takes the rest. Don't restyle zb-remote-table's own display or height.
     */
    :host {
      display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; gap: var(--zb-spacing-md);
      box-sizing: border-box; padding: var(--zb-spacing-md);
    }
    .intro h1 { margin: 0 0 var(--zb-spacing-xs); font-size: 22px; font-weight: 600; }
    .lead { margin: 0 0 var(--zb-spacing-sm); color: var(--zb-secondary-text); }
    details {
      padding: var(--zb-spacing-sm) var(--zb-spacing-md); font-size: 13px; line-height: 1.6;
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: var(--zb-background-card);
    }
    summary { cursor: pointer; font-weight: 600; }
    details ol { margin: var(--zb-spacing-sm) 0 0; padding-left: var(--zb-spacing-lg); }
    details p { margin: var(--zb-spacing-sm) 0 0; color: var(--zb-secondary-text); }
    code { font-size: 12px; }
    .table-container { flex: 1 1 auto; min-height: 400px; }
    .logo-col { width: 56px; }
    .logo { display: block; width: 20px; height: 20px; object-fit: contain; }
  `,
})
export class RemoteTableExample extends ZbRemoteTableContainerComponent {
  private readonly session = inject(ZbSessionService);

  // COMPONENT mode: the base calls list() on start and on every table change; the state stays in the component.
  override mode = ZB_TABLE_MODE.COMPONENT;

  override config: ZbRemoteTableConfig = {
    // A page big enough to overflow the table, so it scrolls and infinite scroll can ask for the next page.
    pageSize: 50,
    searchParams: ['search'],
    // The options endpoint calls the column `status`; the search body wants a `statuses` array.
    filterParams: ['statuses'],
    arrayParams: ['statuses'],
  };

  override displayColumns = ['imageUrl', 'name', 'code', 'status'];
  override displayColumnLabels: Record<string, string> = {
    imageUrl: 'Logo',
    name: 'Name',
    code: 'Code',
    status: 'Status',
  };

  // The base needs these three through super(), so they can't move to inject().
  constructor(activatedRoute: ActivatedRoute, router: Router, tableService: ZbRemoteTableService) {
    super(activatedRoute, router, tableService);
  }

  override list(): void {
    const api = this.session.api();
    if (!api) return;

    const params = this.tableService.getRequestParams();
    const body: SearchProductBody = {};
    if (params['search']) body.search = params['search'];
    if (params['statuses']) body.statuses = params['statuses'];

    this.loading = true;
    const productApi = api.portalClient.getProductApi();
    productApi
      .search(body, params['pageNumber'], params['pageSize'], params['sort'])
      .then((results) => {
        this.tableService.setData({
          items: results.items,
          count: results.count ?? results.items.length,
          // The server's sort and filter options, fetched when the table asks for them.
          getColumnOptions: () =>
            productApi
              .searchProductsOptions()
              .then((w) => w.options as unknown as Record<string, RemoteTableColumnOptions>),
        });
      })
      .catch((err) => {
        console.error('Product search failed', err);
        this.tableService.setData({ items: [], count: 0 });
      })
      .finally(() => {
        this.loading = false;
      });
  }
}
