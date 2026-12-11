import type { Route } from '@angular/router';

import { NAV_ITEMS } from './core/nav';
import { routes } from './app.routes';
import { Home } from './pages/home';

const routePaths = new Set(routes.map((r: Route) => `/${r.path ?? ''}`));

describe('NAV_ITEMS', () => {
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
  it('opens on the rollup', () => {
    const root = routes.find((r) => r.path === '' && r.redirectTo);
    expect(root).toMatchObject({ path: '', redirectTo: 'rollup', pathMatch: 'full' });
  });

  it('keeps the empty home page at the root for when they are removed', () => {
    expect(routes.find((r) => r.path === '' && r.component === Home)).toBeTruthy();
  });

  it('sends unknown paths to the root', () => {
    expect(routes.at(-1)).toMatchObject({ path: '**', redirectTo: '' });
  });
});
