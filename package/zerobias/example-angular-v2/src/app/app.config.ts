import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { CLIPBOARD_OPTIONS, MARKED_OPTIONS, provideMarkdown, SANITIZE } from 'ngx-markdown';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { provideZbApp } from './frame/zb-client';
import { ClipboardButtonComponent } from './shared/markdown-viewer/clipboard-button';
import {
  markdownSanitizerFactory,
  markedOptionsFactory,
} from './shared/markdown-viewer/markdown-config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // The ZeroBias app frame: client + session bootstrap, ngx-library providers (see frame/README.md).
    ...provideZbApp(environment),
    // Demo-specific: markdown rendering for task descriptions + comments (shared/markdown-viewer).
    // Config vendored from zb-ui-lib's ComponentsModule: marked (GFM + target=_blank links),
    // DOMPurify sanitize (allowing GFM task-list checkboxes), and a copy button on code blocks.
    provideMarkdown({
      markedOptions: { provide: MARKED_OPTIONS, useFactory: markedOptionsFactory },
      sanitize: { provide: SANITIZE, useFactory: markdownSanitizerFactory },
      clipboardOptions: {
        provide: CLIPBOARD_OPTIONS,
        useValue: { buttonComponent: ClipboardButtonComponent },
      },
    }),
  ],
};
