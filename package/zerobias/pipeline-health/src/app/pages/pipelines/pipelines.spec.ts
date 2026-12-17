import { importProvidersFrom, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { TestBed } from '@angular/core/testing';
import { MediaMatcher } from '@angular/cdk/layout';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ZbSessionService } from '../../frame/zb-session.service';
import { PipelinesPage } from './pipelines';

const enumOf = (v: string) => ({ toString: () => v });
const pipeline = (id: string) => ({
  id: enumOf(id), name: `Pipeline ${id}`, boundary: { name: 'Prod' }, executionStatus: enumOf('error'), adminStatus: enumOf('on'),
  pipelineJobCount: 2, successRate: 50, frequency: enumOf('daily'),
  lastPipelineJob: { timestamp: '2026-12-04T10:00:00Z', status: enumOf('failed'), jobError: { message: 'Token expired' } },
});

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 4; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
}

describe('PipelinesPage', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  async function render(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        importProvidersFrom(TranslateModule.forRoot()),
        // The remote table listens to a media query; jsdom's has no addEventListener.
        { provide: MediaMatcher, useValue: { matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query), queryParams: query }, queryParams: { subscribe: () => ({ unsubscribe() {} }) }, queryParamMap: of(convertToParamMap(query)) } },
        { provide: ZbSessionService, useValue: {
          api: signal({ toUUID: (id: string) => id, platformClient: { getPipelineApi: () => api } }), org: signal({ id: 'o1' }),
        } },
      ],
    });
    const fixture = TestBed.createComponent(PipelinesPage);
    fixture.detectChanges();
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  beforeEach(() => {
    api = {
      list: vi.fn().mockResolvedValue({ items: [pipeline('p1')], count: 1 }),
      get: vi.fn().mockResolvedValue(pipeline('p9')),
      getAllPipelineJobGroupsByPipeline: vi.fn().mockResolvedValue({ items: [
        { attemptGroupId: 'g1', status: enumOf('failed'), attemptCount: 2, retried: true, finalFailureCategory: 'auth',
          attempts: [{ executionStartTime: '2026-12-04T10:00:00Z' }, { executionStartTime: '2026-12-04T10:05:00Z' }] },
      ] }),
      performActionOnPipeline: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('filters the list by health', async () => {
    const { fixture, el } = await render();
    q(el, 'filter-error')!.click();
    await settle(fixture);
    expect(api['list'].mock.calls.at(-1)?.[7]).toBe('error');
  });

  it('opens the pipeline from ?pipeline= with its recent runs, and runs it now', async () => {
    const { fixture, el } = await render({ pipeline: 'p9', executionStatus: 'warning' });
    expect(api['get']).toHaveBeenCalledWith('p9');
    expect(el.querySelector('.zb-side-drawer-heading')?.textContent).toContain('Pipeline p9');
    expect(q(el, 'pipeline-panel')?.textContent).toContain('Prod');
    expect(q(el, 'panel-last-error')?.textContent).toContain('Token expired');
    expect(q(el, 'runs')?.textContent).toContain('2 attempts');
    expect(q(el, 'filter-warning')?.getAttribute('aria-pressed')).toBe('true');

    q(el, 'btn-run-now')!.click();
    await settle(fixture);
    expect(api['performActionOnPipeline']).toHaveBeenCalledWith('p9', { action: 'runOnce' });
    expect(q(el, 'run-message')?.textContent).toContain('Run started');
  });

  it('keeps ?pipeline= in step with the drawer: its close takes it out, a row puts it in', async () => {
    const { fixture, el } = await render({ pipeline: 'p9' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const pipelineParam = (value: string | null) =>
      expect.objectContaining({ queryParams: { pipeline: value }, queryParamsHandling: 'merge' });

    (el.querySelector('.zb-side-drawer-close') as HTMLElement).click();
    await settle(fixture);
    expect(navigate).toHaveBeenLastCalledWith([], pipelineParam(null));

    const drawer = { open: vi.fn() };
    fixture.componentInstance.onPipelineClick({ id: 'p1' } as never, drawer as never);
    expect(drawer.open).toHaveBeenCalledWith('p1');
    expect(api['getAllPipelineJobGroupsByPipeline']).toHaveBeenLastCalledWith('p1', 1, 15);
  });
});
