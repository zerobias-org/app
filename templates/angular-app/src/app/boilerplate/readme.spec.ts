import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Readme } from './readme';

describe('Readme', () => {
  it('covers the frame, running it, adding a page, the starter pages and publishing', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Readme);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    for (const id of ['frame', 'run', 'page', 'commands', 'skills', 'files', 'boilerplate', 'publish']) {
      expect(el.querySelector(`[data-testid="readme-${id}"]`), id).toBeTruthy();
    }
    expect(el.textContent).toContain('...BOILERPLATE_ROUTES');
    const commands = el.querySelector('[data-testid="readme-commands"]')?.textContent ?? '';
    expect(commands).toContain('node scripts/create-app.mjs --org <org> --app <app>');
    expect(commands).toContain('node scripts/add-page.mjs app-template <page>');
    expect(commands).toContain('npm run gen:nav:check');
    const skills = el.querySelector('[data-testid="readme-skills"]')?.textContent ?? '';
    expect(skills).toContain('create-zerobias-app');
    expect(skills).toContain('add-zerobias-app-page');
    expect(el.textContent).toContain("{ label: 'Reports', path: '/reports', icon: 'description' }");
  });
});
