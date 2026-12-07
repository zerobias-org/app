import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { ZbSessionService } from '../frame/zb-session.service';
import { ApiCallsExample } from './api-calls-example';

describe('ApiCallsExample', () => {
  const boundary = { id: { toString: () => 'b-1' }, name: 'HQ' };
  const toUUID = vi.fn((id: string) => ({ toString: () => id }));
  const getBoundary = vi.fn();
  const api = {
    toUUID,
    danaClient: {
      getMeApi: () => ({ whoAmI: vi.fn().mockResolvedValue({ name: 'Ada', id: { toString: () => 'u-1' } }) }),
      getOrgApi: () => ({ listOrgs: vi.fn().mockResolvedValue({ items: [], count: 0, pageNumber: 1, pageSize: 5 }) }),
    },
    platformClient: {
      getBoundaryApi: () => ({
        listBoundaries: vi.fn().mockResolvedValue({ items: [boundary], count: 1, pageNumber: 1, pageSize: 5 }),
        getBoundary,
      }),
    },
  };

  function render() {
    TestBed.configureTestingModule({
      providers: [{ provide: ZbSessionService, useValue: { api: signal(api) } }],
    });
    const fixture = TestBed.createComponent(ApiCallsExample);
    fixture.detectChanges();
    return fixture;
  }

  async function run(fixture: ReturnType<typeof render>, id: string): Promise<HTMLElement> {
    const el: HTMLElement = fixture.nativeElement;
    (el.querySelector(`[data-testid="api-call-run-${id}"]`) as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    return el;
  }

  it('shows each call with its code', () => {
    const el: HTMLElement = render().nativeElement;
    expect(el.querySelector('[data-testid="api-call-who-am-i"]')?.textContent).toContain('getMeApi().whoAmI()');
    expect(el.querySelectorAll('section.call').length).toBe(5);
  });

  it('runs a call and shows the response, printing SDK values as strings', async () => {
    const el = await run(render(), 'who-am-i');
    expect(el.querySelector('[data-testid="api-call-status-who-am-i"]')?.textContent).toContain('OK');
    const text = el.querySelector('[data-testid="api-call-result-who-am-i"]')?.textContent ?? '';
    expect(text).toContain('"name": "Ada"');
    expect(text).toContain('"id": "u-1"');
  });

  it('gets the boundary the list found, by id', async () => {
    getBoundary.mockResolvedValue(boundary);
    const fixture = render();
    await run(fixture, 'list-boundaries');
    const el = await run(fixture, 'get-boundary');
    expect(toUUID).toHaveBeenCalledWith('b-1');
    expect(el.querySelector('[data-testid="api-call-result-get-boundary"]')?.textContent).toContain('"name": "HQ"');
  });

  it('asks for the list first when there is no boundary yet', async () => {
    const el = await run(render(), 'get-boundary');
    expect(el.querySelector('[data-testid="api-call-status-get-boundary"]')?.textContent).toContain('Failed');
    expect(el.querySelector('[data-testid="api-call-result-get-boundary"]')?.textContent).toContain('run "A list');
  });

  it('shows a failed call with its status and message', async () => {
    getBoundary.mockRejectedValue({ statusCode: 404, message: 'No such boundary' });
    const el = await run(render(), 'error');
    expect(el.querySelector('[data-testid="api-call-status-error"]')?.textContent).toContain('Failed');
    expect(el.querySelector('[data-testid="api-call-result-error"]')?.textContent).toContain('HTTP 404 · No such boundary');
  });
});
