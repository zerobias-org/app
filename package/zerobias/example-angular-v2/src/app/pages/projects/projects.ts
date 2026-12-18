import { Component, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import {
  ZB_TABLE_MODE,
  ZbRemoteTableComponent,
  ZbRemoteTableContainerComponent,
  ZbRemoteTableHeaderComponent,
  ZbRemoteTableService,
  ZbResourceStatusComponent,
  type ZbRemoteTableConfig,
  ZbSideDrawerBodyDirective,
  ZbSideDrawerComponent,
  ZbResourcePageComponent,
} from '@zerobias-org/ngx-library';
import { SearchProjectBody, type ProjectExtended } from '@zerobias-com/portal-sdk';

import { ZbSessionService } from '../../frame/zb-session.service';
import type { RemoteTableColumnOptions } from '../../shared/remote-table-column-options';
import { CreateProjectForm } from './create-project-form';
import { ProjectTypeLabelPipe } from './project-type';

/**
 * Projects — the second `zb-remote-table` read demo (twin of the React app's Projects
 * page). Same two-call shape as Products:
 *
 *   portalClient.getProjectApi().searchOptions()               -> per-column sort/filter metadata
 *   portalClient.getProjectApi().search(body, page, size, sort) -> PagedResults<ProjectExtended>
 *
 * A project sits at the top of the containment chain: project -> boards -> activities -> tasks.
 *
 * Shape trap (same as Products): the options endpoint keys columns `status` / `visibility`, but
 * `SearchProjectBody` wants the PLURAL arrays `statuses` / `visibilities`. `filterParams` /
 * `arrayParams` below carry that mapping so the filters aren't silently dropped server-side.
 */
@Component({
  selector: 'app-projects',
  imports: [
    ZbResourcePageComponent,
    NgClass,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    ZbRemoteTableComponent,
    ZbRemoteTableHeaderComponent,
    ZbResourceStatusComponent,
    ZbSideDrawerComponent,
    ZbSideDrawerBodyDirective,
    CreateProjectForm,
    ProjectTypeLabelPipe,
  ],
  providers: [ZbRemoteTableService],
  template: `
    <zb-side-drawer mode="over" width="90%" heading="Create project" [opened]="createOpen()"
      (closed)="createOpen.set(false)">
      <zb-resource-page [useOutlet]="false" [showImageContainer]="false">
        <span title>Projects</span>
        <p description class="lead">
          <code>getProjectApi().searchOptions()</code> drives the columns; <code>.search(body, page,
          size, sort)</code> fills them. A project contains boards, which carry the activities tasks
          hang off. Click a row to drill into its detail.
        </p>

        <div class="table-container">
          <zb-remote-table
            [columns]="displayColumns"
            [columnLabels]="displayColumnLabels"
            [loading]="loading"
            [selectableRows]="false"
            [rowClickEnabled]="true"
            (rowClick)="openDetail($event)"
            searchPageKey="search"
          >
            <button rightActions mat-stroked-button color="primary" type="button" (click)="createOpen.set(true)">
              <mat-icon>add</mat-icon>Create project
            </button>

            <ng-container matColumnDef="name">
              <th mat-header-cell *matHeaderCellDef>
                <zb-remote-table-header columnKey="name">
                  <span>{{ displayColumnLabels['name'] }}</span>
                </zb-remote-table-header>
              </th>
              <td mat-cell *matCellDef="let p">{{ p.name }}</td>
            </ng-container>

            <ng-container matColumnDef="type">
              <th mat-header-cell *matHeaderCellDef>{{ displayColumnLabels['type'] }}</th>
              <td mat-cell *matCellDef="let p">
                <span class="zb-chip square generic">{{ (p.projectType | projectTypeLabel) || p.type }}</span>
              </td>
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

            <ng-container matColumnDef="visibility">
              <th mat-header-cell *matHeaderCellDef>
                <zb-remote-table-header columnKey="visibility">
                  <span>{{ displayColumnLabels['visibility'] }}</span>
                </zb-remote-table-header>
              </th>
              <td mat-cell *matCellDef="let p">
                <span class="zb-chip square visibility" [ngClass]="p.visibility?.toString()?.toLowerCase()">
                  {{ p.visibility }}
                </span>
              </td>
            </ng-container>

            <ng-container matColumnDef="boardCount">
              <th mat-header-cell *matHeaderCellDef class="num">{{ displayColumnLabels['boardCount'] }}</th>
              <td mat-cell *matCellDef="let p" class="num">{{ p.boardCount ?? 0 }}</td>
            </ng-container>

            <ng-container matColumnDef="memberCount">
              <th mat-header-cell *matHeaderCellDef class="num">{{ displayColumnLabels['memberCount'] }}</th>
              <td mat-cell *matCellDef="let p" class="num">{{ p.memberCount ?? 0 }}</td>
            </ng-container>
          </zb-remote-table>
        </div>
      </zb-resource-page>
      <ng-template zbSideDrawerBody>
        <app-create-project-form />
      </ng-template>
    </zb-side-drawer>
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
    zb-side-drawer { flex: 1 1 auto; min-height: 0; }
    .lead { margin: 0; color: var(--zb-secondary-text); }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--zb-primary); }
    /* Fixed-height box so only the table's inner container scrolls (see products.ts for the why). */
    .table-container { flex: 1 1 auto; min-height: 0; padding: 0 var(--zb-spacing-md) var(--zb-spacing-md); }
    .num { text-align: right; }
  `,
})
export class Projects extends ZbRemoteTableContainerComponent {
  private readonly session = inject(ZbSessionService);

  /** Create-project drawer (code-reveal write demo). */
  protected readonly createOpen = signal(false);

  /** Drill into a project's detail (routed page — query param for static-export compatibility).
   *  `this.router` is the base class's protected Router — no second injection needed. */
  protected openDetail(project: ProjectExtended): void {
    this.router.navigate(['/projects/detail'], { queryParams: { id: project.id.toString() } });
  }

  // COMPONENT mode: the base drives list() on init + on every table interaction (no URL sync).
  override mode = ZB_TABLE_MODE.COMPONENT;

  override config: ZbRemoteTableConfig = {
    // Large page so the first load overflows the bounded scroll container; paging is scroll-driven
    // (the endpoint returns no total count, so there's no numbered paginator).
    pageSize: 50,
    searchParams: ['search'],
    // status -> statuses, visibility -> visibilities (see class doc).
    filterParams: ['statuses', 'visibilities'],
    arrayParams: ['statuses', 'visibilities'],
  };

  override displayColumns = ['name', 'type', 'status', 'visibility', 'boardCount', 'memberCount'];
  override displayColumnLabels: Record<string, string> = {
    name: 'Name',
    type: 'Type',
    status: 'Status',
    visibility: 'Visibility',
    boardCount: 'Boards',
    memberCount: 'Members',
  };

  // The base requires these three via super() — they can't move to inject(). session is injected above.
  constructor(activatedRoute: ActivatedRoute, router: Router, tableService: ZbRemoteTableService) {
    super(activatedRoute, router, tableService);
  }

  override list(): void {
    const api = this.session.api();
    if (!api) return;

    const params = this.tableService.getRequestParams();
    const body: SearchProjectBody = {};
    if (params['search']) body.search = params['search'];
    if (params['statuses']) body.statuses = params['statuses'];
    if (params['visibilities']) body.visibilities = params['visibilities'];

    this.loading = true;
    const projectApi = api.portalClient.getProjectApi();
    projectApi
      .search(body, params['pageNumber'], params['pageSize'], params['sort'])
      .then((results) => {
        this.tableService.setData({
          items: results.items,
          count: results.count ?? results.items.length,
          // Server-declared sort/filter metadata — fetched lazily, only when the table asks.
          getColumnOptions: () =>
            projectApi
              .searchOptions()
              .then((w) => w.options as unknown as Record<string, RemoteTableColumnOptions>),
        });
      })
      .catch((err) => {
        console.error('Project search failed', err);
        this.tableService.setData({ items: [], count: 0 });
      })
      .finally(() => {
        this.loading = false;
      });
  }
}
