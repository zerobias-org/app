import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';

import { PhysicalAlertList } from './physical-alert-list';

describe('PhysicalAlertList', () => {
  let fixture: ComponentFixture<PhysicalAlertList>;
  let nav: { navigate: ReturnType<typeof vi.fn>; navigateToResource: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    nav = { navigate: vi.fn(), navigateToResource: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: NavigationService, useValue: nav }] });
    fixture = TestBed.createComponent(PhysicalAlertList);
    fixture.componentRef.setInput('alerts', [{
      id: 'a1', title: 'Records: controlled equipment behind an unlocked door', severity: 'High', color: '#f85149',
      remediation: 'Fit a badge reader.', alertType: 'query', objectIds: [], botName: 'Controlled rooms without a locked door',
      alertLink: {
        href: 'https://ci.zerobias.com/boundary-manager-app/boundaries/b1/alerts/a1',
        crossApp: 'boundary-manager-app', path: ['boundaries', 'b1', 'alerts', 'a1'],
      },
      botLink: {
        href: 'https://ci.zerobias.com/governance-app/boundaries/b1/alert-bots/bot1/overview',
        crossApp: 'governance-app', path: ['boundaries', 'b1', 'alert-bots', 'bot1', 'overview'],
      },
      controls: [
        { id: 'e1', label: 'PES-12', name: 'Access To Critical Systems', standard: 'Secure Controls Framework 2026.3',
          link: { href: 'https://ci.zerobias.com/resource/e1', resourceId: 'e1' } },
        { id: 'e2', label: 'Facility access controls', name: 'Standard: Facility access controls', standard: 'HIPAA Security Rule', link: null },
      ],
    }]);
    fixture.detectChanges();
  });

  it('shows each alert with its severity, the controls its bot covers, the fix and the bot', () => {
    const el: HTMLElement = fixture.nativeElement;
    const text = (sel: string) => [...el.querySelectorAll(sel)].map((n) => n.textContent?.replace(/\s+/g, ' ').trim());
    expect(text('.title')).toEqual(['Records: controlled equipment behind an unlocked door']);
    expect(text('.severity')).toEqual(['High']);
    expect(text('.control .code')).toEqual(['PES-12', 'Facility access controls']);
    // A control with an id links to its page; one without stays plain text.
    const controls = [...el.querySelectorAll('.control')] as HTMLElement[];
    expect(controls.map((c) => c.tagName)).toEqual(['A', 'SPAN']);
    expect(controls[0].getAttribute('href')).toBe('https://ci.zerobias.com/resource/e1');
    expect(text('.control .standard')).toEqual(['Secure Controls Framework 2026.3', 'HIPAA Security Rule']);
    expect((el.querySelector('.control') as HTMLElement).title).toBe('Secure Controls Framework 2026.3 — Access To Critical Systems');
    expect(text('.fix')).toEqual(['Fit a badge reader.']);
    expect(text('.source')).toEqual(['Alert bot: Controlled rooms without a locked door']);
    expect((el.querySelector('a.title') as HTMLAnchorElement).href).toBe('https://ci.zerobias.com/boundary-manager-app/boundaries/b1/alerts/a1');
    expect((el.querySelector('.source a') as HTMLAnchorElement).href).toBe('https://ci.zerobias.com/governance-app/boundaries/b1/alert-bots/bot1/overview');
  });

  it('sends a plain click through the NavigationService: another app, or a resource by id', () => {
    const el: HTMLElement = fixture.nativeElement;
    const click = (sel: string) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      el.querySelector(sel)!.dispatchEvent(event);
      return event;
    };
    expect(click('a.title').defaultPrevented).toBe(true);
    expect(nav.navigate).toHaveBeenCalledWith(['boundaries', 'b1', 'alerts', 'a1'], { crossApp: 'boundary-manager-app' });
    click('.source a');
    expect(nav.navigate).toHaveBeenLastCalledWith(['boundaries', 'b1', 'alert-bots', 'bot1', 'overview'], { crossApp: 'governance-app' });
    click('a.control');
    expect(nav.navigateToResource).toHaveBeenCalledWith('e1');
  });

  it('leaves a modified click to the browser (new tab, new window)', () => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true });
    fixture.nativeElement.querySelector('a.title').dispatchEvent(event);
    expect(nav.navigate).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
