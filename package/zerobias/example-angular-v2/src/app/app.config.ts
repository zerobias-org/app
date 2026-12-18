import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideZbClientMarkdown } from '@zerobias-com/zerobias-angular-client/markdown-viewer';

import { environment } from '../environments/environment';
import en from '../i18n/en.json';
import { routes } from './app.routes';
import { provideZbApp } from './frame/zb-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // The ZeroBias app frame: client + session bootstrap, ngx-library providers (see frame/README.md).
    // `en`: the English the library components show; `npm run i18n:check` finds a missing key.
    ...provideZbApp(environment, en),
    // Demo-specific: markdown rendering for task descriptions and comments (zb-client-markdown-viewer).
    // The copy button on code blocks needs clipboard.js, loaded in angular.json -> scripts.
    ...provideZbClientMarkdown(),
  ],
};
