import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { ZbSessionService } from '../../frame/zb-session.service';
import { ReviewStore } from '../../core/review-store';
import { SummaryPage } from './summary';

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 4; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
}

const member = (id: string, type: string, over: Record<string, unknown> = {}) => ({
  member: { id: { toString: () => id }, name: `M ${id}`, type: { toString: () => type }, enabled: true, ...over },
  groups: id === 'u3' ? [] : [{ name: 'Eng' }], roles: [{ name: id === 'u1' ? 'Org admin' : 'Viewer' }],
});

describe('SummaryPage', () => {
  it('counts members by type, disabled and groupless, and shows what was flagged', async () => {
    localStorage.clear();
    const searchOrgMembers = vi.fn().mockResolvedValue({
      items: [member('u1', 'USER'), member('u2', 'USER', { enabled: false }), member('u3', 'SERVICE_ACCOUNT')],
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ZbSessionService, useValue: {
          api: signal({ toUUID: (id: string) => id, hydraClient: { getOrgApi: () => ({ searchOrgMembers }) } }),
          org: signal({ id: 'o1', name: 'Org one' }), user: signal({ name: 'Reviewer' }),
        } },
      ],
    });
    TestBed.inject(ReviewStore).decide('u2', 'flag');
    const fixture = TestBed.createComponent(SummaryPage);
    fixture.detectChanges();
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent ?? '';
    expect(q('tile-USER')).toContain('2');
    expect(q('tile-SERVICE_ACCOUNT')).toContain('1');
    expect(q('tile-disabled')).toContain('1');
    expect(q('tile-no-groups')).toContain('1');
    expect(q('summary-flagged')).toContain('M u2');
    expect(q('summary-roles')).toContain('Viewer');
  });
});
