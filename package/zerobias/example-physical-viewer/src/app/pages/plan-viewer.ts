import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';

import { PhysicalDataService, type PhysicalLinkedPlan, type PhysicalPlanTile } from '../physical/physical-data.service';
import { PhysicalViewer } from '../physical/physical-viewer';

/**
 * One floor plan in the physical viewer, filling the content area. The route is `floor-plans/<planId>`, the plan's
 * AuditGraph object id (unique, where a source id is unique only within a boundary and has slashes); the page finds
 * the plan's boundary and source id from it.
 */
@Component({
  selector: 'app-plan-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatIconModule, ZbEmptyStateContainerComponent, PhysicalViewer],
  template: `
    <a class="back" routerLink="/floor-plans"><mat-icon>arrow_back</mat-icon> Floor plans</a>
    @if (plan(); as p) {
      <app-physical-viewer class="viewer" [boundaryId]="p.boundaryId" [planId]="p.id" [planObjectId]="p.objectId"
        (planSelected)="onFloor($event)" />
    } @else {
      <zb-empty-state-container [fill]="true" [loading]="loading()" [emptyText]="missing()" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; box-sizing: border-box; padding: var(--zb-spacing-md); }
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
  private readonly physical = inject(PhysicalDataService);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly planId = computed(() => this.params().get('planId'));

  protected readonly plan = signal<PhysicalPlanTile | null>(null);
  protected readonly loading = signal(true);
  /** Why there is no plan to show, once the lookup is done. */
  protected readonly missing = signal('');

  constructor() {
    effect(() => {
      const planId = this.planId();
      untracked(() => void this.resolve(planId));
    });
  }

  /** Another floor of the same building: that plan's page (so the floor can be linked to). */
  protected onFloor(floor: PhysicalLinkedPlan): void {
    if (floor.objectId) {
      void this.router.navigate(['/floor-plans', floor.objectId]);
    }
  }

  private async resolve(planId: string | null): Promise<void> {
    // A floor switch keeps this page: leave the current plan up until the next one is found.
    this.loading.set(!this.plan());
    this.missing.set('');
    let plan: PhysicalPlanTile | null = null;
    try {
      plan = planId ? await this.physical.locatePlan(planId) : null;
    } catch (err) {
      console.error('Finding the floor plan failed', err);
    }
    if (planId !== this.planId()) {
      return; // another plan was asked for meanwhile
    }
    this.plan.set(plan);
    this.loading.set(false);
    this.missing.set(plan ? '' : 'This floor plan could not be found in any of the org’s boundaries.');
  }
}
