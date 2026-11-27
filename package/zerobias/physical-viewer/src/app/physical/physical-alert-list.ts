import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { PhysicalAlertDialog, type PhysicalAlertDialogData } from './physical-alert-dialog';
import type { PhysicalAlert } from './physical-data.service';

/**
 * Open alerts on the inspector's selection, worst first: just the headline of each (severity, title, the controls it
 * concerns). Clicking one opens the full alert in a dialog: the fix, the bot, the controls and what they map to.
 */
@Component({
  selector: 'app-physical-alert-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @for (alert of alerts(); track alert.id) {
      <button type="button" class="alert" [style.--alert-color]="alert.color" (click)="onOpen(alert)"
        [attr.aria-label]="alert.severity + ' alert: ' + alert.title + '. Open details'">
        <span class="zb-chip dot small" [style.background]="alert.color"></span>
        <span class="text">
          <span class="title">{{alert.title}}</span>
          <span class="meta">
            {{alert.severity}}
            @for (control of alert.controls; track control.id) {
              · {{control.label}}
            }
          </span>
        </span>
        <mat-icon class="open">chevron_right</mat-icon>
      </button>
    }
  `,
  styles: `
    :host { display: block; padding: var(--zb-spacing-xs) 0; }
    .alert {
      display: flex; align-items: flex-start; gap: var(--zb-spacing-sm); box-sizing: border-box;
      width: calc(100% - 2 * var(--zb-spacing-sm));
      margin: var(--zb-spacing-xs) var(--zb-spacing-sm); padding: var(--zb-spacing-sm);
      border: 1px solid var(--zb-divider); border-left: 3px solid var(--alert-color); border-radius: var(--zb-radius-md);
      background: var(--zb-background-card); color: var(--zb-text); font: inherit; text-align: left; cursor: pointer;
    }
    .alert:hover { background: var(--zb-hover-overlay); }
    .alert:focus-visible { outline: 2px solid var(--zb-primary); outline-offset: 1px; }
    .zb-chip.dot { flex: none; margin-top: 4px; }
    .text { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; gap: 2px; }
    .title { font-size: 13px; font-weight: 600; }
    .meta { font-size: 12px; color: var(--zb-secondary-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .open { flex: none; align-self: center; color: var(--zb-secondary-text); }
  `,
})
export class PhysicalAlertList {
  public readonly alerts = input.required<Array<PhysicalAlert & { color: string }>>();
  private readonly dialog = inject(MatDialog);

  public onOpen(alert: PhysicalAlert & { color: string }): void {
    this.dialog.open<PhysicalAlertDialog, PhysicalAlertDialogData>(PhysicalAlertDialog, {
      data: { alert }, width: '640px', maxWidth: '95vw', autoFocus: 'dialog',
    });
  }
}
