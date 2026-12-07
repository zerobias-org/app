import { describe, it, expect, beforeEach } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, type Routes } from '@angular/router';

import { routes } from './app.routes';

@Component({ template: '' })
class Stub {}

/** The app's routes with stub pages (the real ones load data), to check where each URL lands. */
const stubbed = (list: Routes): Routes => list.map((r) => (r.component || r.loadComponent ? { path: r.path, component: Stub } : r));

describe('app routes', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(stubbed(routes))] });
    router = TestBed.inject(Router);
  });

  it('opens the floor plans for the app root and any unknown path', async () => {
    await router.navigateByUrl('/');
    expect(router.url).toBe('/floor-plans');
    await router.navigateByUrl('/no-such-page');
    expect(router.url).toBe('/floor-plans');
  });

  it('opens a plan by its id', async () => {
    await router.navigateByUrl('/floor-plans/0d4f8a2e-1111-4222-8333-944455556666');
    expect(router.url).toBe('/floor-plans/0d4f8a2e-1111-4222-8333-944455556666');
  });

  it('sends the old plan URL to the plan by its object id, or to the floor plans without one', async () => {
    await router.navigateByUrl('/boundaries/b1/plan?id=res%2Flevel-1&object=obj-1');
    expect(router.url).toBe('/floor-plans/obj-1');
    await router.navigateByUrl('/boundaries/b1/plan?id=res%2Flevel-1');
    expect(router.url).toBe('/floor-plans');
  });
});
