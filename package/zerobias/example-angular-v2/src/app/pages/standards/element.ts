import { Component, effect, inject, signal } from '@angular/core';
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
  imports: [MatButtonModule, MatIconModule, RouterLink],
  template: `
    <a mat-button [routerLink]="['/standards', ids().standardId]" class="back">
      <mat-icon>arrow_back</mat-icon>{{ element()?.standardName ?? 'Standard' }}
    </a>
    @if (element(); as e) {
      <h1>{{ e.name }}</h1>
      <p class="meta"><code>{{ e.code }}</code> · {{ e.elementType?.name }} · in {{ e.standardName }}</p>
      @if (e.description) {
        <p class="body">{{ e.description }}</p>
      }
      <dl>
        <dt>Element id</dt><dd><code>{{ e.id.toString() }}</code></dd>
        <dt>Standard id</dt><dd><code>{{ e.standardId.toString() }}</code></dd>
      </dl>
    } @else if (error()) {
      <h1>Element not found</h1>
      <p class="body">{{ error() }}</p>
    } @else {
      <h1>Loading…</h1>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: auto; box-sizing: border-box; padding: var(--zb-spacing-md); }
    .back { align-self: flex-start; }
    h1 { margin: var(--zb-spacing-sm) 0 var(--zb-spacing-xs); }
    .meta { margin: 0 0 var(--zb-spacing-md); color: var(--zb-secondary-text); }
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
