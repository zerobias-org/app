import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';
import { ZbDialogComponent, ZbSimpleListComponent, ZbSimpleListItemComponent } from '@zerobias-org/ngx-library';

import { PhysicalDataService, type PhysicalAlert, type PhysicalCrosswalkMapping, type PhysicalLink } from './physical-data.service';

/** Mapped elements shown per control; the rest are a "+N more" link to the control's own page (its crosswalk). */
const MAX_MAPPINGS = 12;

export interface PhysicalAlertDialogData {
  alert: PhysicalAlert & { color: string };
}

/** A control's crosswalk once its lookup has answered: the first few mappings, by standard, and how many more. */
interface ControlMappings {
  groups: Array<{ standard: string; items: PhysicalCrosswalkMapping[] }>;
  more: number;
}

/** The first `MAX_MAPPINGS` mappings (sorted by standard) grouped under their standard, so each standard shows once. */
function groupMappings(maps: PhysicalCrosswalkMapping[]): ControlMappings {
  const groups: ControlMappings['groups'] = [];
  for (const mapped of maps.slice(0, MAX_MAPPINGS)) {
    const last = groups[groups.length - 1];
    if (last?.standard === mapped.standard) {
      last.items.push(mapped);
    } else {
      groups.push({ standard: mapped.standard, items: [mapped] });
    }
  }
  return { groups, more: Math.max(0, maps.length - MAX_MAPPINGS) };
}

/**
 * One alert in full: its severity, the fix, the bot that raised it, and the controls that bot covers, each with what it
 * maps to in the boundary's standards (the catalog's crosswalks). Links open the alert, the bot and the elements in the
 * platform UI. Opened from the inspector's Alerts tab, which keeps only the headline.
 */
@Component({
  selector: 'app-physical-alert-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ZbDialogComponent, ZbSimpleListComponent, ZbSimpleListItemComponent, MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <zb-dialog [title]="alert.title" superTitle="Alert" [showCloseX]="true" [showCancel]="false" [showAction]="false"
      (cancel)="close()">
      <zb-simple-list [fill]="true">
        <zb-simple-list-item label="Severity" class="single-line-clamp">
          <span class="severity"><span class="zb-chip dot small" [style.background]="alert.color"></span>{{alert.severity}}</span>
        </zb-simple-list-item>
        @if (alert.remediation) {
          <zb-simple-list-item label="Remediation" class="single-line-clamp label-start">
            <span class="remediation">{{alert.remediation}}</span>
          </zb-simple-list-item>
        }
        @if (alert.botName) {
          <zb-simple-list-item label="Raised by" class="single-line-clamp">
            @if (alert.botLink; as link) {
              <a class="link" [href]="link.href" target="_blank" rel="noopener" (click)="onOpen($event, link)">{{alert.botName}}</a>
            } @else {
              {{alert.botName}}
            }
          </zb-simple-list-item>
        }
      </zb-simple-list>

      @if (alert.controls.length) {
        <zb-simple-list headerLabel="Controls" [fill]="true" class="controls">
          @for (control of alert.controls; track control.id) {
            <zb-simple-list-item [label]="control.label" class="single-line-clamp label-start">
              <div class="control">
                @if (control.link; as link) {
                  <a class="link" [href]="link.href" target="_blank" rel="noopener" (click)="onOpen($event, link)">{{control.name}}</a>
                } @else {
                  <span>{{control.name}}</span>
                }
                <span class="standard">{{control.standard}}</span>
                @if (control.standardId) {
                  @if (mappings()[control.id]; as maps) {
                    @if (maps.groups.length) {
                      <div class="maps">
                        <span class="maps-label">Maps to</span>
                        @for (group of maps.groups; track group.standard) {
                          <span class="maps-standard" [title]="group.standard">{{group.standard}}</span>
                          <div class="chips">
                            @for (mapped of group.items; track mapped.id) {
                              <a class="zb-chip dense mapped" [href]="mapped.link.href" target="_blank" rel="noopener"
                                (click)="onOpen($event, mapped.link)"
                                [matTooltip]="mapped.name + (mapped.relationship ? ' (' + mapped.relationship + ')' : '')">{{mapped.label}}</a>
                            }
                          </div>
                        }
                        @if (maps.more && control.link) {
                          <a class="link more" [href]="control.link.href" target="_blank" rel="noopener"
                            (click)="onOpen($event, control.link)">+{{maps.more}} more</a>
                        }
                      </div>
                    } @else {
                      <span class="hint">No mappings into this boundary's standards.</span>
                    }
                  } @else {
                    <span class="hint">Looking up mappings…</span>
                  }
                }
              </div>
            </zb-simple-list-item>
          }
        </zb-simple-list>
      }

      @if (alert.alertLink; as link) {
        <a leftAction mat-button [href]="link.href" target="_blank" rel="noopener" (click)="onOpen($event, link)">
          <mat-icon>open_in_new</mat-icon>Open in Boundary Manager
        </a>
      }
    </zb-dialog>
  `,
  styles: `
    :host { display: block; }
    .severity { display: inline-flex; align-items: center; gap: var(--zb-spacing-sm); }
    .remediation { white-space: pre-line; }
    .controls { margin-top: var(--zb-spacing-md); }
    /*
     * The list item's text cell grows to its content's widest line, and the one-line (ellipsized) standard names would
     * still count at full length. contain: inline-size takes the content out of that sizing, so the column is the row's
     * width and the ellipses cut there.
     */
    .control { display: flex; flex-direction: column; gap: 2px; min-width: 0; width: 100%; contain: inline-size; }
    .standard, .hint, .maps-label { font-size: 12px; color: var(--zb-secondary-text); }
    .maps { display: flex; flex-direction: column; gap: var(--zb-spacing-xs); min-width: 0; margin-top: var(--zb-spacing-sm); }
    .maps-standard {
      min-width: 0; font-size: 11px; color: var(--zb-secondary-text);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .chips { display: flex; flex-wrap: wrap; gap: var(--zb-spacing-xs); min-width: 0; }
    /* .zb-chip is min-width: max-content; capped so a long element name ellipsizes (the tooltip has it all). */
    .mapped { display: block; min-width: 0; max-width: 100%; text-decoration: none; color: var(--zb-text); }
    a.mapped:hover { color: var(--zb-primary); }
    .link { color: var(--zb-primary); text-decoration: none; }
    .link:hover { text-decoration: underline; }
    .more { font-size: 12px; }
  `,
})
export class PhysicalAlertDialog {
  protected readonly alert = inject<PhysicalAlertDialogData>(MAT_DIALOG_DATA).alert;
  private readonly dialogRef = inject(MatDialogRef<PhysicalAlertDialog>);
  private readonly nav = inject(NavigationService);
  private readonly physical = inject(PhysicalDataService);

  /** Each control's crosswalk by element id; missing until its lookup answers. */
  protected readonly mappings = signal<Record<string, ControlMappings>>({});

  constructor() {
    for (const control of this.alert.controls) {
      if (!control.standardId) {
        continue;
      }
      void this.physical.crosswalk(this.alert.boundaryId, control).then((maps) => this.mappings.update((m) => ({
        ...m, [control.id]: groupMappings(maps),
      })));
    }
  }

  public close(): void {
    this.dialogRef.close();
  }

  /**
   * A plain click goes through the client's NavigationService: in the portal's iframe the portal switches apps or
   * resolves the resource; standalone it opens the portal in a new tab. A modified or middle click keeps the href.
   */
  public onOpen(event: MouseEvent, link: PhysicalLink): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    if ('resourceId' in link) {
      this.nav.navigateToResource(link.resourceId);
    } else {
      this.nav.navigate(link.path, { crossApp: link.crossApp });
    }
  }
}
