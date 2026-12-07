import { Pipe, type PipeTransform } from '@angular/core';

import { relative } from './pipelines';

/** A date as "5m ago" / "in 4h"; "—" for none. */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(date: Date | null | undefined): string {
    return relative(date ?? null);
  }
}
