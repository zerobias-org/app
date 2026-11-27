import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';

import type { PhysicalAlert, PhysicalLink } from './physical-data.service';

/** Open alerts on the inspector's selection: worst first, each with its severity, the controls its bot covers, the fix and the bot. */
@Component({
  selector: 'app-physical-alert-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (alert of alerts(); track alert.id) {
      <div class="alert" [style.--alert-color]="alert.color">
        <div class="head">
          @if (alert.alertLink; as link) {
            <a class="title" [href]="link.href" target="_blank" rel="noopener" (click)="onOpen($event, link)"
              title="Open the alert in Boundary Manager">{{alert.title}}</a>
          } @else {
            <span class="title">{{alert.title}}</span>
          }
          <span class="severity">{{alert.severity}}</span>
        </div>
        @if (alert.controls.length) {
          <div class="controls">
            @for (control of alert.controls; track control.id) {
              @if (control.link; as link) {
                <a class="control" [href]="link.href" target="_blank" rel="noopener" (click)="onOpen($event, link)"
                  [title]="control.standard + ' — ' + control.name">
                  <span class="code">{{control.label}}</span>
                  <span class="standard">{{control.standard}}</span>
                </a>
              } @else {
                <span class="control" [title]="control.standard + ' — ' + control.name">
                  <span class="code">{{control.label}}</span>
                  <span class="standard">{{control.standard}}</span>
                </span>
              }
            }
          </div>
        }
        @if (alert.remediation) {
          <div class="fix">{{alert.remediation}}</div>
        }
        @if (alert.botName) {
          <div class="source">Alert bot:
            @if (alert.botLink; as link) {
              <a [href]="link.href" target="_blank" rel="noopener" (click)="onOpen($event, link)"
                title="Open the alert bot in Governance">{{alert.botName}}</a>
            } @else {
              {{alert.botName}}
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    /* Each alert a card that stands off the panel: tinted by its severity, a severity edge, a border and a shadow. */
    .alert {
      margin: var(--zb-spacing-sm);
      padding: var(--zb-spacing-sm) var(--zb-spacing-md);
      border: 1px solid color-mix(in srgb, var(--alert-color) 35%, var(--zb-divider));
      border-left: 4px solid var(--alert-color);
      border-radius: var(--zb-radius-md);
      background: color-mix(in srgb, var(--alert-color) 10%, var(--zb-background-card));
      box-shadow: var(--zb-shadow-md);
      font-size: 12px;
    }
    .head { display: flex; align-items: center; gap: var(--zb-spacing-sm); }
    .title { flex: 1 1 auto; font-weight: 600; }
    .severity {
      flex: none; padding: 1px 8px; border-radius: var(--zb-radius-pill);
      border: 1px solid var(--alert-color); background: color-mix(in srgb, var(--alert-color) 25%, var(--zb-background-card));
      color: var(--zb-text); font-size: 11px; font-weight: 600;
    }
    .fix { margin-top: 4px; color: var(--zb-secondary-text); white-space: pre-line; }
    .controls { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
    .control {
      display: inline-flex; flex-direction: column; padding: 2px 8px; border-radius: var(--zb-radius-sm);
      border: 1px solid var(--zb-divider); font-weight: 600; font-size: 11px; max-width: 100%;
    }
    .standard { font-weight: 400; font-size: 10px; color: var(--zb-secondary-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .source { margin-top: 6px; font-size: 11px; color: var(--zb-secondary-text); }
    a.control { color: var(--zb-text); }
    a.control:hover { border-color: var(--zb-primary); text-decoration: none; }
    a.control:hover .code { color: var(--zb-primary); }
    a { color: var(--zb-primary); text-decoration: none; }
    a:hover { text-decoration: underline; }
    a.title { color: var(--zb-text); }
  `,
})
export class PhysicalAlertList {
  public readonly alerts = input.required<Array<PhysicalAlert & { color: string }>>();
  private readonly nav = inject(NavigationService);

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
