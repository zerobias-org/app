import { importProvidersFrom, signal } from '@angular/core';
import { MediaMatcher } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { ZbSessionService } from '../../frame/zb-session.service';
import { ReviewStore } from '../../core/review-store';
import { ReviewPage } from './review';

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 4; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
}

const member = (id: string) => ({
  member: { id: { toString: () => id }, name: `User ${id}`, email: `${id}@example.com`, type: { toString: () => 'USER' }, enabled: true },
  groups: [{ name: 'Eng' }], roles: [{ name: 'Viewer' }],
});

describe('ReviewPage', () => {
  let searchOrgMembers: ReturnType<typeof vi.fn>;

  async function render() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        importProvidersFrom(TranslateModule.forRoot()),
        { provide: MediaMatcher, useValue: { matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) } },
        { provide: ZbSessionService, useValue: {
          api: signal({ toUUID: (id: string) => id, hydraClient: { getOrgApi: () => ({ searchOrgMembers }) } }),
          org: signal({ id: 'o1', name: 'Org one' }), user: signal({ name: 'Reviewer' }),
        } },
      ],
    });
    const fixture = TestBed.createComponent(ReviewPage);
    fixture.detectChanges();
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  beforeEach(() => {
    localStorage.clear();
    searchOrgMembers = vi.fn().mockResolvedValue({ items: [member('u1'), member('u2')], count: 2 });
  });

  it('lists the org members of the reviewed types', async () => {
    const { el } = await render();
    expect(searchOrgMembers).toHaveBeenCalledWith('o1', expect.objectContaining({ types: ['USER', 'SERVICE_ACCOUNT', 'API_KEY'] }), 1, 50);
    expect(q(el, 'member-u1')?.textContent).toContain('User u1');
    expect(q(el, 'review-progress')?.textContent).toContain('0 of 2 reviewed');
  });

  it('records Keep and Flag, and clears a decision clicked again', async () => {
    const { fixture, el } = await render();
    q(el, 'keep-u1')!.click();
    q(el, 'flag-u2')!.click();
    fixture.detectChanges();
    expect(q(el, 'review-progress')?.textContent).toContain('2 of 2 reviewed');
    expect(q(el, 'review-progress')?.textContent).toContain('1 flagged');

    q(el, 'keep-u1')!.click();
    fixture.detectChanges();
    expect(TestBed.inject(ReviewStore).cycle().decisions['u1']).toBeUndefined();
  });

  it('asks before starting a new review', async () => {
    const { fixture, el } = await render();
    q(el, 'keep-u1')!.click();
    q(el, 'btn-new-cycle')!.click();
    fixture.detectChanges();
    expect(TestBed.inject(ReviewStore).decided()).toBe(1);
    q(el, 'btn-new-cycle-confirm')!.click();
    fixture.detectChanges();
    expect(TestBed.inject(ReviewStore).decided()).toBe(0);
  });
});
