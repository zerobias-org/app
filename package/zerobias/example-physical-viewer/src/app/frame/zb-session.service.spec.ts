import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { ZbClientService } from './zb-client.service';
import { ZbSessionService } from './zb-session.service';

describe('ZbSessionService — switching org', () => {
  let service: ZbSessionService;
  let app: { selectOrg: ReturnType<typeof vi.fn>; getWhoAmI: () => Subject<any>; getCurrentOrg: () => Subject<any> };
  let org$: Subject<any>;

  beforeEach(() => {
    org$ = new Subject();
    app = { selectOrg: vi.fn().mockResolvedValue(undefined), getWhoAmI: () => new Subject(), getCurrentOrg: () => org$ };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: ZbClientService, useValue: { api: {}, app } }] });
    service = TestBed.inject(ZbSessionService);
    service.connect();
    org$.next({ id: 'org-a', name: 'UI Development' });
  });

  it('restarts the app after switching to another org', async () => {
    const restart = vi.spyOn(service, 'restartApp').mockImplementation(() => {});

    await service.selectOrg({ id: 'org-b', name: 'ZeroBias' } as any);

    expect(app.selectOrg).toHaveBeenCalledWith({ id: 'org-b', name: 'ZeroBias' });
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it('does not restart when the org picked is the current one', async () => {
    const restart = vi.spyOn(service, 'restartApp').mockImplementation(() => {});

    await service.selectOrg({ id: 'org-a', name: 'UI Development' } as any);

    expect(restart).not.toHaveBeenCalled();
  });

  it('does not restart when the switch fails', async () => {
    const restart = vi.spyOn(service, 'restartApp').mockImplementation(() => {});
    app.selectOrg.mockRejectedValue(new Error('forbidden'));

    await expect(service.selectOrg({ id: 'org-b' } as any)).rejects.toThrow('forbidden');
    expect(restart).not.toHaveBeenCalled();
  });
});
