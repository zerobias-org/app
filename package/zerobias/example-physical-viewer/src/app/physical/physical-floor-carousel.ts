import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import type { PhysicalLinkedPlan } from './physical-data.service';

/**
 * The floors of a building as pips between up / down chevrons over the right edge of the canvas: top floor first, the
 * shown floor filled, the faint floor under it half-filled, floors still loading pulsing; the floor's name is the
 * tooltip. Picking a floor (or stepping) only asks; the viewer switches the canvas.
 */
@Component({
  selector: 'app-physical-floor-carousel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  host: { role: 'navigation', 'aria-label': 'Floors' },
  template: `
    <button mat-icon-button class="zb-icon-button small floor-step" (click)="step.emit(1)" [disabled]="!canUp()"
      matTooltip="Floor up" matTooltipPosition="left">
      <mat-icon>keyboard_arrow_up</mat-icon>
    </button>
    <div class="floor-track">
      @for (floor of floors(); track floor.id) {
        <button type="button" class="floor-pip" [class.active]="floor.id === active()" [class.below]="floor.id === below()"
          [class.loading]="!ready()[floor.id]" [attr.aria-current]="floor.id === active() ? 'true' : null"
          [attr.aria-label]="floor.label" (click)="pick.emit(floor.id)" [matTooltip]="floor.label" matTooltipPosition="left">
        </button>
      }
    </div>
    <button mat-icon-button class="zb-icon-button small floor-step" (click)="step.emit(-1)" [disabled]="!canDown()"
      matTooltip="Floor down" matTooltipPosition="left">
      <mat-icon>keyboard_arrow_down</mat-icon>
    </button>
  `,
  styleUrl: './physical-floor-carousel.scss',
})
export class PhysicalFloorCarousel {
  /** Top floor first. */
  public readonly floors = input.required<PhysicalLinkedPlan[]>();
  public readonly active = input<string | null>(null);
  public readonly below = input<string | null>(null);
  /** Plan id → its level has loaded. */
  public readonly ready = input<Record<string, boolean>>({});
  public readonly canUp = input(false);
  public readonly canDown = input(false);
  public readonly pick = output<string>();
  public readonly step = output<1 | -1>();
}
