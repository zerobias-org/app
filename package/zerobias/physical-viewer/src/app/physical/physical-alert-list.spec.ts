import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { PhysicalAlertDialog } from './physical-alert-dialog';
import { PhysicalAlertList } from './physical-alert-list';

describe('PhysicalAlertList', () => {
  let fixture: ComponentFixture<PhysicalAlertList>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  const alert = {
    id: 'a1', boundaryId: 'b1', title: 'Records: controlled equipment behind an unlocked door', severity: 'High', color: '#f85149',
    remediation: 'Fit a badge reader.', alertType: 'query', objectIds: [], botName: 'Controlled rooms without a locked door',
    alertLink: null, botLink: null,
    controls: [
      { id: 'e1', standardId: 'scf', label: 'PES-12', name: 'Access To Critical Systems', standard: 'SCF', link: null },
      { id: 'e2', standardId: null, label: 'Facility access controls', name: 'Facility access controls', standard: 'HIPAA', link: null },
    ],
  };

  beforeEach(() => {
    dialog = { open: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: MatDialog, useValue: dialog }] });
    fixture = TestBed.createComponent(PhysicalAlertList);
    fixture.componentRef.setInput('alerts', [alert]);
    fixture.detectChanges();
  });

  it('shows only the headline: title, severity and the control codes', () => {
    const el: HTMLElement = fixture.nativeElement;
    const text = (sel: string) => el.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
    expect(text('.title')).toBe('Records: controlled equipment behind an unlocked door');
    expect(text('.meta')).toBe('High · PES-12 · Facility access controls');
    // The fix, the bot and the links live in the dialog.
    expect(el.textContent).not.toContain('Fit a badge reader.');
    expect(el.textContent).not.toContain('Controlled rooms without a locked door');
    expect(el.querySelector('a')).toBeNull();
  });

  it('opens the alert in a dialog', () => {
    (fixture.nativeElement.querySelector('button.alert') as HTMLButtonElement).click();
    expect(dialog.open).toHaveBeenCalledWith(PhysicalAlertDialog, expect.objectContaining({ data: { alert } }));
  });
});
