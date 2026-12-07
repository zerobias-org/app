import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZbSessionService } from '../frame/zb-session.service';
import type { MemberRow } from './members';
import { ReviewStore } from './review-store';

const member = (id: string, name: string): MemberRow => ({
  id, name, email: `${id}@example.com`, avatarUrl: null, type: 'USER', status: 'active', enabled: true, created: null,
  groups: ['Eng'], roles: ['Viewer'], groupsText: 'Eng', rolesText: 'Viewer',
});

describe('ReviewStore', () => {
  let org: ReturnType<typeof signal<{ id: string; name: string }>>;

  function create() {
    TestBed.configureTestingModule({
      providers: [{ provide: ZbSessionService, useValue: { org, user: signal({ name: 'Reviewer' }) } }],
    });
    const store = TestBed.inject(ReviewStore);
    TestBed.tick();
    return store;
  }

  beforeEach(() => {
    localStorage.clear();
    org = signal({ id: 'o1', name: 'Org one' });
  });

  it('keeps decisions per org across reloads, and clears them on a new cycle', () => {
    const store = create();
    store.decide('u1', 'keep');
    store.decide('u2', 'flag', ' too broad ');
    expect(store.decided()).toBe(2);
    expect(store.flagged()).toBe(1);
    expect(store.cycle().decisions['u2']).toMatchObject({ decision: 'flag', note: 'too broad', by: 'Reviewer' });

    TestBed.resetTestingModule();
    expect(create().decided()).toBe(2);

    org.set({ id: 'o2', name: 'Org two' });
    TestBed.tick();
    expect(TestBed.inject(ReviewStore).decided()).toBe(0);
  });

  it('exports every member with its decision, quoting cells and defusing formulas', () => {
    const store = create();
    store.decide('u1', 'flag', '=HYPERLINK("x")');
    const csv = store.toCsv([member('u1', 'Ada "A"'), member('u2', 'Bo')]).split('\n');
    expect(csv[1]).toBe('Name,Email,Type,Status,Enabled,Groups,Roles,Decision,Note,Decided by,Decided at');
    expect(csv[2]).toContain('"Ada ""A"""');
    expect(csv[2]).toContain('"Flag","\'=HYPERLINK(""x"")"');
    expect(csv[3]).toContain('"Not reviewed"');
  });
});
