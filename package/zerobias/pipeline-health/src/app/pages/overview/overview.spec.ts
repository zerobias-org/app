import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { ZbSessionService } from '../../frame/zb-session.service';
import { OverviewPage } from './overview';

const enumOf = (v: string) => ({ toString: () => v });
const pipeline = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  id: enumOf(id), name: `Pipeline ${id}`, boundary: { name: 'Prod' }, executionStatus: enumOf(status), adminStatus: enumOf('on'),
  pipelineJobCount: 10, successRate: status === 'ok' ? 100 : 50,
  lastPipelineJob: { timestamp: '2026-12-04T10:00:00Z', status: enumOf('failed'), jobError: { message: `${id} broke` } },
  lastSuccessfulPipelineJob: { timestamp: new Date().toISOString() },
  ...over,
});

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 4; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
}

describe('OverviewPage', () => {
  let list: ReturnType<typeof vi.fn>;

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ZbSessionService, useValue: {
          api: signal({ platformClient: { getPipelineApi: () => ({ list }) } }), org: signal({ id: 'o1' }),
        } },
      ],
    });
    const fixture = TestBed.createComponent(OverviewPage);
    fixture.detectChanges();
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  }
  const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    list = vi.fn().mockResolvedValue({ items: [pipeline('a', 'ok'), pipeline('b', 'error'), pipeline('c', 'warning'), pipeline('d', 'error')] });
  });

  it('counts the pipelines by health and weights the success rate by runs', async () => {
    const el = await render();
    expect(list).toHaveBeenCalledWith(1, 100);
    expect(q(el, 'tile-error')?.textContent).toContain('2');
    expect(q(el, 'tile-warning')?.textContent).toContain('1');
    expect(q(el, 'tile-ok')?.textContent).toContain('1');
    // (100 + 50 + 50 + 50) / 4 = 62.5 → 63%
    expect(q(el, 'tile-success')?.textContent).toContain('63%');
  });

  it('lists the failing and warning pipelines with their last error', async () => {
    const el = await render();
    const attention = q(el, 'overview-attention')!;
    expect(attention.textContent).toContain('Pipeline b');
    expect(attention.textContent).toContain('b broke');
    expect(attention.textContent).not.toContain('Pipeline a');
  });

  it('shows an empty state for an org with no pipelines', async () => {
    list.mockResolvedValue({ items: [] });
    const el = await render();
    expect(q(el, 'overview-empty')).toBeTruthy();
  });

  it('says when the pipelines could not be loaded', async () => {
    list.mockRejectedValue(new Error('500'));
    const el = await render();
    expect(q(el, 'overview-error')?.textContent).toContain('could not be loaded');
  });
});
