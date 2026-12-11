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
  it('opens on a page: your first one (add-page points the root at it), else the read me while the starter pages are in', () => {
    // add-page puts its redirect above the starter pages' one, so the first match is the one that applies.
    const root = routes.find((r) => r.path === '' && r.redirectTo);
    if (root) {
      expect(root).toMatchObject({ path: '', pathMatch: 'full' });
      expect(['readme', ...NAV_ITEMS.map((item) => item.path.slice(1))]).toContain(root.redirectTo);
    } else {
      expect(routes.find((r) => r.path === '' && r.component === Home)).toBeTruthy();
    }
  });

  it('keeps the empty home page at the root for when they are removed', () => {
    expect(routes.find((r) => r.path === '' && r.component === Home)).toBeTruthy();
  });

  it('sends unknown paths to the root', () => {
    expect(routes.at(-1)).toMatchObject({ path: '**', redirectTo: '' });
  });
});
