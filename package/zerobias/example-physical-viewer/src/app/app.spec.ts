import type { Route } from '@angular/router';

import { NAV_ITEMS } from './core/nav';
import { routes } from './app.routes';

const routePaths = new Set(routes.map((r: Route) => `/${r.path ?? ''}`));

describe('NAV_ITEMS', () => {
  it('starts with the floor plans', () => {
    expect(NAV_ITEMS[0]).toMatchObject({ path: '/floor-plans', label: 'Floor plans' });
  });

  it('has unique paths', () => {
    const paths = NAV_ITEMS.map((item) => item.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('only links to routes that exist', () => {
    for (const item of NAV_ITEMS) {
      expect(routePaths.has(item.path), item.path).toBe(true);
    }
  });
});

describe('routes', () => {
  it('opens on the floor plans', () => {
    expect(routes.find((r) => r.path === '' && r.redirectTo)).toMatchObject({ path: '', redirectTo: 'floor-plans', pathMatch: 'full' });
  });

  it('opens a plan by its AuditGraph object id', () => {
    expect(routes.find((r) => r.path === 'floor-plans/:planId')?.loadComponent).toBeTruthy();
  });

  it('sends the old plan URL to the plan, or to the floor plans without one', () => {
    const redirect = routes.find((r) => r.path === 'boundaries/:boundaryId/plan')?.redirectTo as (to: { queryParams: Record<string, string> }) => string;
    expect(redirect({ queryParams: { id: 'Plans/1', object: 'obj-1' } })).toBe('/floor-plans/obj-1');
    expect(redirect({ queryParams: {} })).toBe('/floor-plans');
  });

  it('sends unknown paths to the floor plans', () => {
    expect(routes.at(-1)).toMatchObject({ path: '**', redirectTo: 'floor-plans' });
  });
});
