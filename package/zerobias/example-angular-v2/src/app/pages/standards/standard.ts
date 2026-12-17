import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  ZB_TABLE_MODE,
  ZbRemoteTableComponent,
  ZbRemoteTableContainerComponent,
  ZbResourcePageComponent,
  ZbRemoteTableService,
  type ZbRemoteTableConfig,
} from '@zerobias-org/ngx-library';
import type { ElementExtended, StandardExtendedGet } from '@zerobias-com/platform-sdk';

import { ZbSessionService } from '../../frame/zb-session.service';

/**
 * A standard (`standards/:standardId`) and its elements. This is the `standard` resource's page: the param is named
 * `<resourceType>Id`, so zb-gen-nav writes `standard: [<app>/standards/{{standardId}}]` into the app's resource_map,
 * and the portal fills `{{standardId}}` with the standard's id when it opens one here.
 *
 *   platformClient.getStandardApi().get(standardId)
 *   platformClient.getStandardApi().listElements(standardId, pageNumber, pageSize, elementTypeId, search)
 */
@Component({
  selector: 'app-standard',
  imports: [MatTableModule, MatButtonModule, MatIconModule, RouterLink, ZbRemoteTableComponent, ZbResourcePageComponent],
  providers: [ZbRemoteTableService],
  template: `
    <!-- ngx-library's resource page: the standard in the header card, its elements in the body. -->
    <zb-resource-page [useOutlet]="false" [showImageContainer]="false" [type]="standardType()">
      <a superTitle mat-button routerLink="/standards" class="back"><mat-icon>arrow_back</mat-icon>Standards</a>
      <span title>
        @if (standard(); as s) { {{ s.name }} } @else if (error()) { Standard not found } @else { Loading… }
      </span>
      <div description>
        @if (standard(); as s) {
          @if (s.description) { <p class="lead">{{ s.description }}</p> }
        } @else if (error()) {
          <p class="lead">{{ error() }}</p>
        }
      </div>
      <p resourceDetails class="meta">
        @if (standard(); as s) { <code>{{ s.code }}</code> · {{ s.elementCount }} elements }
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
        <ng-container matColumnDef="code">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['code'] }}</th>
          <td mat-cell *matCellDef="let e"><code>{{ e.code }}</code></td>
        </ng-container>
        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['name'] }}</th>
          <td mat-cell *matCellDef="let e">{{ e.name }}</td>
        </ng-container>
        <ng-container matColumnDef="elementType">
          <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['elementType'] }}</th>
          <td mat-cell *matCellDef="let e">{{ e.elementType?.name }}</td>
        </ng-container>
      </zb-remote-table>
    </div>
    </zb-resource-page>
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; box-sizing: border-box; }
    zb-resource-page { flex: 1 1 auto; min-height: 0; }
    .back { align-self: flex-start; }
    /* zb-resource-page pads its header card; the body pads the table. */
    .table-container { flex: 1 1 auto; min-height: 400px; padding: 0 var(--zb-spacing-md) var(--zb-spacing-md); }
    .meta { margin: var(--zb-spacing-xs) 0 0; color: var(--zb-secondary-text); }
    .lead { color: var(--zb-secondary-text); margin: 0; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--zb-primary); }
  `,
})
export class Standard extends ZbRemoteTableContainerComponent {
  private readonly session = inject(ZbSessionService);
  private readonly nav = inject(Router);

  /** The `:standardId` route param. */
  readonly standardId = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('standardId') ?? '')), {
    initialValue: '',
  });
  readonly standard = signal<StandardExtendedGet | null>(null);
  readonly error = signal<string | null>(null);
  /** The type chip: framework, benchmark or standard. */
  readonly standardType = computed(() => this.standard()?.standardType?.toString() ?? '');

  override mode = ZB_TABLE_MODE.COMPONENT;
  override config: ZbRemoteTableConfig = { pageSize: 50, searchParams: ['search'] };
  override displayColumns = ['code', 'name', 'elementType'];
  override displayColumnLabels: Record<string, string> = { code: 'Code', name: 'Name', elementType: 'Type' };

  constructor(activatedRoute: ActivatedRoute, router: Router, tableService: ZbRemoteTableService) {
    super(activatedRoute, router, tableService);
    effect(() => {
      const api = this.session.api();
      const id = this.standardId();
      if (!api || !id) return;
      this.standard.set(null);
      this.error.set(null);
      api.platformClient
        .getStandardApi()
        .get(api.toUUID(id))
        .then((s) => this.standard.set(s))
        .catch((err) => this.error.set(err?.message ?? String(err)));
    });
  }

  override list(): void {
    const api = this.session.api();
    const id = this.standardId();
    if (!api || !id) return;
    const params = this.tableService.getRequestParams();
    this.loading = true;
    api.platformClient
      .getStandardApi()
      .listElements(api.toUUID(id), params['pageNumber'], params['pageSize'], undefined, params['search'] || undefined)
      .then((results) => this.tableService.setData({ items: results.items, count: results.count ?? results.items.length }))
      .catch((err) => {
        console.error('Elements list failed', err);
        this.tableService.setData({ items: [], count: 0 });
      })
      .finally(() => {
        this.loading = false;
      });
  }

  /** An element's page, under its standard: `standards/:standardId/elements/:elementId`. */
  open(element: ElementExtended): void {
    this.nav.navigate(['/standards', this.standardId(), 'elements', element.id.toString()]);
  }
}
