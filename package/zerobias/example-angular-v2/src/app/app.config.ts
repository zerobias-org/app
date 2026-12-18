import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideZbClientMarkdown } from '@zerobias-com/zerobias-angular-client/markdown-viewer';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { provideZbApp } from './frame/zb-client';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // The ZeroBias app frame: client + session bootstrap, ngx-library providers (see frame/README.md).
    ...provideZbApp(environment),
    // Demo-specific: markdown rendering for task descriptions and comments (zb-client-markdown-viewer).
    // The copy button on code blocks needs clipboard.js, loaded in angular.json -> scripts.
    ...provideZbClientMarkdown(),
  ],
};
