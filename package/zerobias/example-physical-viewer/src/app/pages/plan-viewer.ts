import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

import type { PhysicalLinkedPlan } from '../physical/physical-data.service';
import { PhysicalViewer } from '../physical/physical-viewer';

/** One floor plan in the physical viewer, filling the content area. The plan id rides in the query (it has slashes). */
@Component({
  selector: 'app-plan-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatIconModule, PhysicalViewer],
  template: `
    <a class="back" routerLink="/"><mat-icon>arrow_back</mat-icon> Floor plans</a>
    <app-physical-viewer class="viewer" [boundaryId]="boundaryId()" [planId]="planId()" [planObjectId]="planObjectId()"
      (planSelected)="onFloor($event)" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
    .back {
      display: inline-flex; align-items: center; gap: var(--zb-spacing-xs);
      color: var(--zb-primary); text-decoration: none; margin-bottom: var(--zb-spacing-sm);
    }
    .viewer { flex: 1 1 auto; min-height: 0; border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); overflow: hidden; }
  `,
})
export class PlanViewer {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly boundaryId = computed(() => this.params().get('boundaryId'));
  protected readonly planId = computed(() => this.query().get('id'));
  /** The plan's AuditGraph object id, when several objects share its source id. */
  protected readonly planObjectId = computed(() => this.query().get('object'));

  /** Another floor of the same building: same page, that plan in the query (so the floor can be linked to). */
  protected onFloor(floor: PhysicalLinkedPlan): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { id: floor.id, object: floor.objectId } });
  }
}
