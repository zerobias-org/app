import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ZbPortalTestHarnessComponent } from '../to-ngx-library/zb-portal-test-harness/zb-portal-test-harness';

/** TEMP — dev-only: this app in the stand-in portal (to-ngx-library's test harness). Remove before merge. */
@Component({
  selector: 'app-portal-test',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ZbPortalTestHarnessComponent],
  template: `<zb-portal-test-harness appName="physical-viewer" />`,
  styles: `:host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }`,
})
export class PortalTest {}
