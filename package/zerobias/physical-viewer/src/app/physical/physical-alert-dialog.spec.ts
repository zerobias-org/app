import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NavigationService } from '@zerobias-com/zerobias-angular-client';
import { EMPTY } from 'rxjs';

import { PhysicalAlertDialog } from './physical-alert-dialog';
import { PhysicalDataService } from './physical-data.service';

describe('PhysicalAlertDialog', () => {
  let fixture: ComponentFixture<PhysicalAlertDialog>;
  let nav: { navigate: ReturnType<typeof vi.fn>; navigateToResource: ReturnType<typeof vi.fn> };
  let crosswalk: ReturnType<typeof vi.fn>;
  let dialogRef: { close: ReturnType<typeof vi.fn>; keydownEvents: () => typeof EMPTY; backdropClick: () => typeof EMPTY };
  const mapped = (n: number) => ({
    id: `m${n}`, label: `9.2.${n}`, name: `Requirement 9.2.${n}`, standard: 'PCI DSS v4.0.1', relationship: 'equal',
    link: { href: `https://ci.zerobias.com/resource/m${n}`, resourceId: `m${n}` },
  });
  const alert = {
    id: 'a1', boundaryId: 'b1', title: 'Records: controlled equipment behind an unlocked door', severity: 'High', color: '#f85149',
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
      { id: 'e1', standardId: 'scf', label: 'PES-12', name: 'Access To Critical Systems', standard: 'Secure Controls Framework',
        link: { href: 'https://ci.zerobias.com/resource/e1', resourceId: 'e1' } },
      { id: 'e2', standardId: null, label: 'Facility access controls', name: 'Facility access controls', standard: 'HIPAA', link: null },
    ],
  };

  async function render() {
    fixture = TestBed.createComponent(PhysicalAlertDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    nav = { navigate: vi.fn(), navigateToResource: vi.fn() };
    dialogRef = { close: vi.fn(), keydownEvents: () => EMPTY, backdropClick: () => EMPTY };
    // PES-12 maps to ten PCI requirements; the HIPAA control has no standard id, so it is never looked up.
    crosswalk = vi.fn().mockResolvedValue([
      ...Array.from({ length: 11 }, (_, i) => mapped(i + 1)),
      { ...mapped(12), standard: 'SOC 2', label: 'CC6.4' }, { ...mapped(13), standard: 'SOC 2' }, { ...mapped(14), standard: 'SOC 2' },
    ]);
    TestBed.configureTestingModule({ providers: [
      { provide: MAT_DIALOG_DATA, useValue: { alert } },
      { provide: MatDialogRef, useValue: dialogRef },
      { provide: NavigationService, useValue: nav },
      { provide: PhysicalDataService, useValue: { crosswalk } },
    ] });
  });

  it('shows the alert in full: severity, fix, the bot and each control', async () => {
    const el = await render();
    const text = (sel: string) => [...el.querySelectorAll(sel)].map((n) => n.textContent?.replace(/\s+/g, ' ').trim());
    expect(el.textContent).toContain('Records: controlled equipment behind an unlocked door');
    expect(text('.severity')).toEqual(['High']);
    expect(text('.remediation')).toEqual(['Fit a badge reader.']);
    expect(text('.control .standard')).toEqual(['Secure Controls Framework', 'HIPAA']);
    const bot = [...el.querySelectorAll('a.link')].find((a) => a.textContent?.includes('Controlled rooms')) as HTMLAnchorElement;
    expect(bot.href).toBe('https://ci.zerobias.com/governance-app/boundaries/b1/alert-bots/bot1/overview');
  });

  it("shows what each control maps to, grouped by standard: the first twelve, then a link to the control's page for the rest", async () => {
    const el = await render();
    expect(crosswalk).toHaveBeenCalledTimes(1);
    expect(crosswalk).toHaveBeenCalledWith('b1', expect.objectContaining({ id: 'e1' }));
    // Each standard once, its elements as chips under it.
    expect([...el.querySelectorAll('.maps-standard')].map((s) => s.textContent)).toEqual(['PCI DSS v4.0.1', 'SOC 2']);
    const chips = [...el.querySelectorAll('a.mapped')] as HTMLAnchorElement[];
    expect(chips.map((a) => a.textContent?.trim())).toEqual(
      ['9.2.1', '9.2.2', '9.2.3', '9.2.4', '9.2.5', '9.2.6', '9.2.7', '9.2.8', '9.2.9', '9.2.10', '9.2.11', 'CC6.4']);
    const more = el.querySelector('a.more') as HTMLAnchorElement;
    expect(more.textContent?.trim()).toBe('+2 more');
    expect(more.href).toBe('https://ci.zerobias.com/resource/e1');
  });

  it('says so when a control maps to nothing in the boundary', async () => {
    crosswalk.mockResolvedValue([]);
    const el = await render();
    expect(el.querySelector('.maps')).toBeNull();
    expect(el.querySelector('.hint')?.textContent).toContain("No mappings into this boundary's standards.");
  });

  it('opens links through the NavigationService on a plain click', async () => {
    const el = await render();
    const click = (target: Element) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      target.dispatchEvent(event);
      return event;
    };
    expect(click(el.querySelector('a.mapped')!).defaultPrevented).toBe(true);
    expect(nav.navigateToResource).toHaveBeenCalledWith('m1');
    click(el.querySelector('a[leftAction]')!);
    expect(nav.navigate).toHaveBeenCalledWith(['boundaries', 'b1', 'alerts', 'a1'], { crossApp: 'boundary-manager-app' });
  });

  it('leaves a modified click to the browser', async () => {
    const el = await render();
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true });
    el.querySelector('a.mapped')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(nav.navigateToResource).not.toHaveBeenCalled();
  });

  it('closes from the close X', async () => {
    const el = await render();
    (el.querySelector('.close-button') as HTMLButtonElement).click();
    expect(dialogRef.close).toHaveBeenCalled();
  });
});
