import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZbSessionService } from '../../frame/zb-session.service';
import { groupBy, initialsOf, presetRange, RollupPage, type RollupTask } from './rollup';

const DAY = 24 * 60 * 60 * 1000;

/** A task as the search returns it, last updated `daysAgo` days before now. */
function apiTask(code: string, status: string, person: string, board: string, daysAgo = 0) {
  return {
    id: { toString: () => `id-${code}` },
    code,
    name: `Task ${code}`,
    status,
    updated: { toString: () => new Date(Date.now() - daysAgo * DAY).toISOString() },
    board: { name: board },
    assigned: { contactName: person, imageUrl: person === 'Ada Lovelace' ? 'https://img.test/ada.png' : '/images/team.svg' },
  };
}

describe('presetRange', () => {
  // Thursday, 10 Dec 2026.
  const today = new Date(2026, 11, 10, 15, 30);

  it('this week runs from Monday to today', () => {
    expect(presetRange('this-week', today)).toEqual({ from: new Date(2026, 11, 7), to: new Date(2026, 11, 10) });
  });

  it('last week runs Monday to Sunday', () => {
    expect(presetRange('last-week', today)).toEqual({ from: new Date(2026, 10, 30), to: new Date(2026, 11, 6) });
  });

  it('this month starts on the 1st; last 30 days includes today', () => {
    expect(presetRange('this-month', today).from).toEqual(new Date(2026, 11, 1));
    expect(presetRange('last-30', today).from).toEqual(new Date(2026, 10, 11));
  });
});

describe('initialsOf', () => {
  it('takes the first and last initials', () => {
    expect(initialsOf('Ada King Lovelace')).toBe('AL');
    expect(initialsOf('admins')).toBe('A');
  });
});

describe('groupBy', () => {
  const t = (assignee: string, status: RollupTask['status']) => ({ assignee, status }) as RollupTask;

  it('counts biggest first and splits each group by status', () => {
    const groups = groupBy([t('A', 'done'), t('B', 'done'), t('B', 'in_progress'), t('B', 'done')], (x) => x.assignee);
    expect(groups.map((g) => [g.name, g.count, g.share])).toEqual([['B', 3, 1], ['A', 1, 1 / 3]]);
    expect(groups[0].segments.map((s) => [s.status.id, s.count])).toEqual([['done', 2], ['in_progress', 1]]);
  });
});

describe('RollupPage', () => {
  const search = vi.fn();

  async function render() {
    TestBed.configureTestingModule({
      providers: [{ provide: ZbSessionService, useValue: { api: signal({ portalClient: { getTaskApi: () => ({ search }) } }) } }],
    });
    const fixture = TestBed.createComponent(RollupPage);
    fixture.detectChanges();
    await fixture.whenStable();
    // The load runs from an effect; let its promises settle.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    search.mockReset().mockResolvedValue({
      items: [
        apiTask('t-1', 'done', 'Ada Lovelace', 'Specs'),
        apiTask('t-2', 'done', 'Grace Hopper', 'Specs'),
        apiTask('t-3', 'in_progress', 'Ada Lovelace', 'Mockups'),
        apiTask('t-4', 'awaiting_approval', 'Grace Hopper', 'Mockups'),
        apiTask('t-old', 'done', 'Ada Lovelace', 'Specs', 60),
      ],
    });
  });

  it('loads every status once, newest first, and shows only done tasks by default', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0][0]).toEqual({ statuses: ['done', 'awaiting_approval', 'in_progress'] });
    expect(search.mock.calls[0][3]).toEqual({ active: 'updated', direction: 'desc' });
    expect(el.querySelector('h1')?.textContent).toContain('Rollup');
    expect(el.querySelector('[data-testid="rollup-total-done"] .value')?.textContent).toBe('2');
    expect(el.querySelector('[data-testid="rollup-total-in_progress"]')).toBeNull();
    expect(el.querySelectorAll('[data-testid="rollup-table"] tbody tr').length).toBe(2);
  });

  it('adds the open statuses without loading again', async () => {
    const fixture = await render();
    fixture.componentInstance.onStatuses(['done', 'in_progress', 'awaiting_approval']);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(search).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[data-testid="rollup-total-in_progress"] .value')?.textContent).toBe('1');
    expect(el.querySelector('[data-testid="rollup-total-awaiting_approval"] .value')?.textContent).toBe('1');
    expect(el.querySelectorAll('[data-testid="rollup-table"] tbody tr').length).toBe(4);
    expect(fixture.componentInstance.personLabel()).toBe('Assigned to');
  });

  it('never drops the last status', async () => {
    const fixture = await render();
    fixture.componentInstance.onStatuses([]);
    expect(fixture.componentInstance.statuses()).toEqual(['done']);
  });

  it('filters by person, and uses pictures only when they are absolute URLs', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;
    expect(page.everyone().map((p) => [p.name, p.avatar])).toEqual([
      ['Ada Lovelace', 'https://img.test/ada.png'],
      ['Grace Hopper', null],
    ]);
    page.people.set(['Grace Hopper']);
    fixture.detectChanges();
    expect(page.tasks().map((t) => t.code)).toEqual(['t-2']);
  });
});
