import { Component, effect, inject, signal } from '@angular/core';
import { ZbResourcePageComponent } from '@zerobias-org/ngx-library';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { ElementExtended } from '@zerobias-com/platform-sdk';

import { ZbSessionService } from '../../frame/zb-session.service';

/**
 * One element of a standard (`standards/:standardId/elements/:elementId`). This is the `element` resource's page:
 * zb-gen-nav writes `element: [<app>/standards/{{standardId}}/elements/{{elementId}}]`, and the portal fills both
 * params, `{{standardId}}` from the element's parent standard and `{{elementId}}` from the element.
 *
 *   platformClient.getStandardApi().getElement(standardId, elementId)
 */
@Component({
  selector: 'app-element',
  imports: [MatButtonModule, MatIconModule, RouterLink, ZbResourcePageComponent],
  template: `
    <!-- ngx-library's resource page: the element in the header card, its ids in the body. -->
    <zb-resource-page [useOutlet]="false" [showImageContainer]="false" [type]="element()?.elementType?.name ?? ''">
      <a superTitle mat-button [routerLink]="['/standards', ids().standardId]" class="back">
        <mat-icon>arrow_back</mat-icon>{{ element()?.standardName ?? 'Standard' }}
      </a>
      <span title>
        @if (element(); as e) { {{ e.name }} } @else if (error()) { Element not found } @else { Loading… }
      </span>
      <p resourceDetails class="meta">
        @if (element(); as e) { <code>{{ e.code }}</code> · in {{ e.standardName }} }
      </p>

      <div class="content">
        @if (element(); as e) {
          @if (e.description) {
            <p class="body">{{ e.description }}</p>
          }
          <dl>
            <dt>Element id</dt><dd><code>{{ e.id.toString() }}</code></dd>
            <dt>Standard id</dt><dd><code>{{ e.standardId.toString() }}</code></dd>
          </dl>
        } @else if (error()) {
          <p class="body">{{ error() }}</p>
        }
      </div>
    </zb-resource-page>
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: auto; box-sizing: border-box; }
    .back { align-self: flex-start; }
    .meta { margin: var(--zb-spacing-xs) 0 0; color: var(--zb-secondary-text); }
    /* zb-resource-page pads its header card; the body pads its own content. */
    .content { padding: 0 var(--zb-spacing-md) var(--zb-spacing-md); }
    .body { max-width: 900px; white-space: pre-line; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--zb-spacing-xs) var(--zb-spacing-md); color: var(--zb-secondary-text); }
    dd { margin: 0; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--zb-primary); }
  `,
})
export class StandardElement {
  private readonly session = inject(ZbSessionService);

  /** The `:standardId` (from the parent route) and `:elementId` route params. */
  readonly ids = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((p) => ({ standardId: p.get('standardId') ?? '', elementId: p.get('elementId') ?? '' }))),
    { initialValue: { standardId: '', elementId: '' } },
  );
  readonly element = signal<ElementExtended | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const api = this.session.api();
      const { standardId, elementId } = this.ids();
      if (!api || !standardId || !elementId) return;
      this.element.set(null);
      this.error.set(null);
      api.platformClient
        .getStandardApi()
        .getElement(api.toUUID(standardId), api.toUUID(elementId))
        .then((e) => this.element.set(e))
        .catch((err) => this.error.set(err?.message ?? String(err)));
    });
  }
}
