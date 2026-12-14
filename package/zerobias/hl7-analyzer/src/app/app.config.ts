import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { provideZbApp } from './frame/zb-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // The ZeroBias app frame: client + session bootstrap, ngx-library providers (see frame/README.md).
    ...provideZbApp(environment),
    // HL7-specific wording for zb-remote-table, merged over the frame's English strings (this initializer runs
    // after the frame's has set them). "Starts with", not "Contains": the receiver's filter language has no
    // contains operator, so the control-id search is compiled to a prefix match.
    provideAppInitializer(() => {
      inject(TranslateService).setTranslation(
        'en',
        { ZbRemoteTable: { Contains: 'Starts with', NoDataFound: 'No messages found' } },
        true,
      );
    }),
  ],
};
