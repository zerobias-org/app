import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { ZbSessionService } from '../../frame/zb-session.service';
import { StatusPage } from './status';

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 4; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
}

describe('StatusPage', () => {
  let performActionOnPipeline: ReturnType<typeof vi.fn>;

  async function render() {
    performActionOnPipeline = vi.fn().mockResolvedValue(undefined);
    const page = (items: unknown[]) => vi.fn().mockResolvedValue({ items });
    const api = {
      toUUID: (id: string) => id,
      hubClient: {
        getNodeApi: () => ({ list: page([{ id: 'n1', name: 'Office node', status: 'down', boundaryId: 'b1' }]) }),
        getConnectionApi: () => ({ list: page([{ id: 'c1', name: 'GitHub', status: 'up', deployment: { nodeId: 'n1' } }]) }),
        getScopeApi: () => ({ getSlim: vi.fn().mockResolvedValue({ connectionId: 'c1' }) }),
      },
      platformClient: { getPipelineApi: () => ({
        list: page([{ id: 'p1', name: 'Repos', executionStatus: 'ok', adminStatus: 'on', boundaryId: 'b1', boundary: { name: 'Prod' }, targets: { gh: 'scope-1' } }]),
        performActionOnPipeline,
      }) },
    };
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), { provide: ZbSessionService, useValue: { api: signal(api), org: signal({ id: 'o1' }) } }],
    });
    const fixture = TestBed.createComponent(StatusPage);
    fixture.detectChanges();
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  it('draws the four columns and ranks the down node as the root cause', async () => {
    const { el } = await render();
    expect(q(el, 'column-boundary')?.textContent).toContain('Prod');
    expect(q(el, 'column-node')?.textContent).toContain('Office node');
    expect(q(el, 'card-auditgraph:b1')?.textContent).toContain('Prod AuditGraph');
    expect(q(el, 'card-pipeline:p1')?.classList).toContain('blocked');
    expect(q(el, 'stat-blocked')?.textContent).toContain('1');
    expect(q(el, 'cause-node:n1')?.textContent).toContain('breaks 1 pipeline · 1 AuditGraph');
  });

  it('opens a pipeline in the panel and runs it', async () => {
    const { fixture, el } = await render();
    q(el, 'card-pipeline:p1')!.click();
    await settle(fixture);
    expect(q(el, 'panel-title')?.textContent).toContain('Repos');
    expect(q(el, 'panel-reason')?.textContent).toContain('Office node');
    q(el, 'btn-run-now')!.click();
    await settle(fixture);
    expect(performActionOnPipeline).toHaveBeenCalledWith('p1', expect.objectContaining({ action: expect.anything() }));
  });

  it('narrows the map to the chains that match the search', async () => {
    const { fixture, el } = await render();
    const input = q(el, 'status-search') as HTMLInputElement;
    input.value = 'nothing-matches';
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(q(el, 'card-node:n1')).toBeNull();
  });
});
