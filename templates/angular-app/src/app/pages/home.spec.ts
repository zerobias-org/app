import { TestBed } from '@angular/core/testing';

import { Home } from './home';

describe('Home', () => {
  function render(): HTMLElement {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('starts as an empty state', () => {
    expect(render().querySelector('[data-testid="home-empty"]')?.textContent).toContain('Nothing here yet');
  });

  it('says how to add a page and what to do before publishing', () => {
    const el = render();
    const page = el.querySelector('[data-testid="home-steps-page"]')?.textContent ?? '';
    expect(page).toContain('src/app/pages/');
    expect(page).toContain('src/app/app.routes.ts');
    expect(page).toContain("{ label: 'Reports', path: '/reports', icon: 'description' }");
    const publish = el.querySelector('[data-testid="home-steps-publish"]')?.textContent ?? '';
    expect(publish).toContain('npm run gen:nav');
    expect(publish).toContain('public/images/nav/color/');
  });
});
