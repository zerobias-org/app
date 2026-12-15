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

describe('resource routes', () => {
  /** Every full route path, children joined to their parents. */
  const fullPaths = (list: Route[], prefix = ''): string[] =>
    list.flatMap((r) => {
      const full = [prefix, r.path ?? ''].filter(Boolean).join('/');
      return [full, ...fullPaths(r.children ?? [], full)];
    });

  it('names each param for its resource type, so the portal can open a standard or an element here', () => {
    // zb-gen-nav writes these into nav/app's resource_map: `standard` and `element` (camelCase param minus "Id").
    const paths = fullPaths(routes);
    expect(paths).toContain('standards/:standardId');
    expect(paths).toContain('standards/:standardId/elements/:elementId');
  });

  it('declares the task drawer\'s query param, so the portal can open a task in it', () => {
    // zb-gen-nav writes it into the resource_map as <app>/tasks?selectedTask={{taskId}}.
    expect(routes.find((r) => r.path === 'tasks')?.data).toMatchObject({ resourceQuery: { selectedTask: 'task' } });
  });
});
