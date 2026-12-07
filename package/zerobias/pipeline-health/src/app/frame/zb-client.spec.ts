import { describe, expect, it } from 'vitest';

import { provideZbApp } from './zb-client';

/** The `'environment'` value provideZbApp hands the client (the providers are plain objects; nothing is bootstrapped). */
const environmentOf = (providers: unknown[]) =>
  (providers.find((p: any) => p?.provide === 'environment') as { useValue: any }).useValue;

describe('provideZbApp', () => {
  it("passes the portal's origin to the client, for standalone links out of the app", () => {
    const env = environmentOf(provideZbApp({
      production: false, isLocalDev: true, localPortalOrigin: 'http://localhost:4200', portalOrigin: 'https://ci.zerobias.com',
    }));
    expect(env.portalOrigin).toBe('https://ci.zerobias.com');
    expect(env.localPortalOrigin).toBe('http://localhost:4200');
    expect(env.socketUrlPath).toBe('');
  });

  it('leaves the portal origin unset when the app is served beside the portal', () => {
    const env = environmentOf(provideZbApp({ production: true, isLocalDev: false, portalOrigin: '' }));
    expect(env.portalOrigin).toBeUndefined();
    expect(env.socketUrlPath).toBe('/session');
  });
});
