import type { Route } from '@angular/router';

import { NAV_ITEMS } from './core/nav';
import { routes } from './app.routes';
import { Home } from './pages/home/home';

const routePaths = new Set(routes.map((r: Route) => `/${r.path ?? ''}`));

describe('NAV_ITEMS', () => {
  it('starts with Home', () => {
    expect(NAV_ITEMS[0]).toMatchObject({ path: '/home', label: 'Home' });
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
  it('opens on the home page: the root redirects to it', () => {
    expect(routes.find((r) => r.path === '' && r.redirectTo)).toMatchObject({ path: '', redirectTo: 'home', pathMatch: 'full' });
    expect(routes.find((r) => r.path === 'home' && r.component === Home)).toBeTruthy();
  });

  it('sends unknown paths to the root', () => {
    expect(routes.at(-1)).toMatchObject({ path: '**', redirectTo: '' });
  });
});
