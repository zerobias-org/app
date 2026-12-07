import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { ZerobiasClientApi } from '@zerobias-com/zerobias-client';

import { ZbSessionService } from '../frame/zb-session.service';

/** One worked call: what it shows, the code, and how to run it live. */
interface ExampleCall {
  id: string;
  title: string;
  why: string;
  code: string;
  run: (api: ZerobiasClientApi) => Promise<unknown>;
}

/** A finished run: how it went, how long it took, and the response (or the error) as text. */
interface CallResult {
  ok: boolean;
  ms: number;
  text: string;
}

const MAX_RESULT_CHARS = 4000;

/**
 * SDK values (UUID, URL, DateTime, enum values) are classes with their own toString(); JSON.stringify would print them
 * as `{}`. Print them as their string form.
 */
function show(value: unknown): string {
  const text = JSON.stringify(
    value,
    (_key, v) => {
      if (v && typeof v === 'object' && !Array.isArray(v) && v.toString !== Object.prototype.toString) {
        return String(v);
      }
      return v;
    },
    2,
  ) ?? String(value);
  return text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}\n… (${text.length} characters)` : text;
}

/** An error as the platform reports it: the HTTP status and message when there is one. */
function showError(err: unknown): string {
  const e = err as { statusCode?: number; status?: number; message?: string; key?: string };
  const status = e?.statusCode ?? e?.status;
  return [status ? `HTTP ${status}` : null, e?.key, e?.message ?? String(err)].filter(Boolean).join(' · ');
}

/** An id that exists nowhere, to show what a failed call looks like. */
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

/**
 * API calls: how a page talks to the platform. Every call goes through `ZbSessionService.api()`, the client the frame
 * set up (the session, the org, the SDKs). Each card shows the code and runs it live against your org.
 */
@Component({
  selector: 'app-api-calls-example',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="page">
      <section class="intro" data-testid="api-calls-intro">
        <h1>API calls</h1>
        <p class="lead">
          Every page reaches the platform through <code>ZbSessionService.api()</code>: one client, already signed in
          and in your org. Each card shows a call and runs it live.
        </p>
        <details>
          <summary>The basics</summary>
          <ul>
            <li><b>Get the client:</b> <code>private readonly session = inject(ZbSessionService);</code> then
              <code>const api = this.session.api();</code> (undefined until the session is ready).</li>
            <li><b>Pick a service client</b>, then an API: <code>api.danaClient</code> (users, orgs),
              <code>api.platformClient</code> (boundaries, objects, alerts), <code>api.portalClient</code> (products,
              standards), <code>api.hubClient</code> (nodes, connections) and more.</li>
            <li><b>Every call returns a Promise.</b> Lists return <code>PagedResults</code>: <code>items</code>,
              <code>count</code>, <code>pageNumber</code>, <code>pageSize</code>. Pages start at 1. A <code>count</code> of -1
              means the server didn't count: keep asking for the next page until one comes back short.</li>
            <li><b>Ids are UUID objects</b> in the SDK: keep them as strings in your components and convert at the call,
              <code>api.toUUID(id)</code>. Turn them back with <code>id.toString()</code>.</li>
            <li><b>The org is implicit:</b> calls run in the user's current org (the account menu switches it).</li>
            <li><b>The user and org</b> are also signals: <code>session.user()</code>, <code>session.org()</code>.</li>
          </ul>
          <p>The source is <code>src/app/boilerplate/api-calls-example.ts</code>.</p>
        </details>
      </section>

      @for (call of calls; track call.id) {
        <section class="call" [attr.data-testid]="'api-call-' + call.id">
          <header>
            <div>
              <h2>{{ call.title }}</h2>
              <p class="why">{{ call.why }}</p>
            </div>
            <button mat-stroked-button type="button" (click)="onRun(call)" [disabled]="running()[call.id]"
              [attr.data-testid]="'api-call-run-' + call.id">
              <mat-icon>play_arrow</mat-icon>Run
            </button>
          </header>
          <pre class="code"><code>{{ call.code }}</code></pre>
          @if (running()[call.id]) {
            <p class="status">Running…</p>
          } @else if (results()[call.id]; as result) {
            <p class="status" [class.error]="!result.ok" [attr.data-testid]="'api-call-status-' + call.id">
              {{ result.ok ? 'OK' : 'Failed' }} · {{ result.ms }} ms
            </p>
            <pre class="result" [attr.data-testid]="'api-call-result-' + call.id">{{ result.text }}</pre>
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host { display: block; overflow: auto; }
    .page {
      max-width: 900px; margin: 0 auto; padding: var(--zb-spacing-md);
      display: flex; flex-direction: column; gap: var(--zb-spacing-md);
    }
    .intro h1 { margin: 0 0 var(--zb-spacing-xs); font-size: 22px; font-weight: 600; }
    .lead { margin: 0 0 var(--zb-spacing-sm); color: var(--zb-secondary-text); }
    details, .call {
      padding: var(--zb-spacing-sm) var(--zb-spacing-md);
      border: 1px solid var(--zb-divider); border-radius: var(--zb-radius-md); background: var(--zb-background-card);
    }
    details { font-size: 13px; line-height: 1.6; }
    summary { cursor: pointer; font-weight: 600; }
    details ul { margin: var(--zb-spacing-sm) 0 0; padding-left: var(--zb-spacing-lg); }
    details p { margin: var(--zb-spacing-sm) 0 0; color: var(--zb-secondary-text); }
    .call header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--zb-spacing-md); }
    .call h2 { margin: 0; font-size: 15px; font-weight: 600; }
    .why { margin: var(--zb-spacing-xs) 0 0; font-size: 13px; color: var(--zb-secondary-text); }
    pre {
      margin: var(--zb-spacing-sm) 0 0; padding: var(--zb-spacing-sm) var(--zb-spacing-md); overflow: auto;
      border-radius: var(--zb-radius-sm); background: var(--zb-background); font-size: 12px; line-height: 1.5;
    }
    .result { max-height: 320px; }
    .status { margin: var(--zb-spacing-sm) 0 0; font-size: 12px; color: var(--zb-color-success); }
    .status.error { color: var(--zb-color-error); }
    code { font-size: 12px; }
  `,
})
export class ApiCallsExample {
  private readonly session = inject(ZbSessionService);

  protected readonly running = signal<Record<string, boolean>>({});
  protected readonly results = signal<Record<string, CallResult>>({});

  /** The first boundary the list call found, for the get-by-id call. */
  private firstBoundaryId: string | null = null;

  protected readonly calls: ExampleCall[] = [
    {
      id: 'who-am-i',
      title: 'Who am I',
      why: 'The signed-in user. The frame already has it as session.user(); this is the call behind it.',
      code: `const me = await api.danaClient.getMeApi().whoAmI();`,
      run: (api) => api.danaClient.getMeApi().whoAmI(),
    },
    {
      id: 'list-orgs',
      title: 'A paged list: your orgs',
      why: 'Lists take (pageNumber, pageSize) and return PagedResults. Pages start at 1. This one returns all your '
        + 'orgs at once and fails if pageSize is smaller than that, so ask for plenty (the org switcher uses 50).',
      code: `const page = await api.danaClient.getOrgApi().listOrgs(1, 50);
// page.items, page.count, page.pageNumber, page.pageSize`,
      run: (api) => api.danaClient.getOrgApi().listOrgs(1, 50),
    },
    {
      id: 'list-boundaries',
      title: "A list in your org: boundaries",
      why: "Platform data is per org: this lists the current org's boundaries (switch org in the account menu).",
      code: `const page = await api.platformClient.getBoundaryApi().listBoundaries(1, 5);
const names = page.items.map((b) => b.name);`,
      run: async (api) => {
        const page = await api.platformClient.getBoundaryApi().listBoundaries(1, 5);
        this.firstBoundaryId = page.items[0]?.id?.toString() ?? null;
        return page;
      },
    },
    {
      id: 'get-boundary',
      title: 'Get one by id',
      why: 'Ids are strings in your components; convert at the call with api.toUUID(). Run the list above first.',
      code: `const boundaryId: string = '…';   // e.g. from a route param
const boundary = await api.platformClient.getBoundaryApi().getBoundary(api.toUUID(boundaryId));`,
      run: (api) => {
        if (!this.firstBoundaryId) {
          return Promise.reject(new Error('No boundary yet: run "A list in your org: boundaries" first (or this org has none).'));
        }
        return api.platformClient.getBoundaryApi().getBoundary(api.toUUID(this.firstBoundaryId));
      },
    },
    {
      id: 'error',
      title: 'When a call fails',
      why: 'Calls reject with the platform error: catch it, and read its status and message.',
      code: `try {
  await api.platformClient.getBoundaryApi().getBoundary(api.toUUID('${MISSING_ID}'));
} catch (err) {
  // err.statusCode (e.g. 404), err.message
}`,
      run: (api) => api.platformClient.getBoundaryApi().getBoundary(api.toUUID(MISSING_ID)),
    },
  ];

  async onRun(call: ExampleCall): Promise<void> {
    const api = this.session.api();
    if (!api) {
      this.results.update((r) => ({ ...r, [call.id]: { ok: false, ms: 0, text: 'The session is not ready yet.' } }));
      return;
    }
    this.running.update((r) => ({ ...r, [call.id]: true }));
    const started = performance.now();
    let result: CallResult;
    try {
      const value = await call.run(api);
      result = { ok: true, ms: Math.round(performance.now() - started), text: show(value) };
    } catch (err) {
      result = { ok: false, ms: Math.round(performance.now() - started), text: showError(err) };
    }
    this.results.update((r) => ({ ...r, [call.id]: result }));
    this.running.update((r) => ({ ...r, [call.id]: false }));
  }
}
