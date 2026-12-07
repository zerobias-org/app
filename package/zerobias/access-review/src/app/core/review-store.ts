import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { ZbSessionService } from '../frame/zb-session.service';
import type { MemberRow } from './members';
import { TYPE_LABELS } from './members';

export type Decision = 'keep' | 'flag';

export interface ReviewDecision {
  decision: Decision;
  note?: string;
  by: string;
  at: string;
}

/** One review cycle of one org: when it started, and a decision per member id. */
export interface ReviewCycle {
  startedAt: string;
  decisions: Record<string, ReviewDecision>;
}

const KEY_PREFIX = 'zb-access-review:';

/**
 * The current review cycle's decisions, per org. The platform has nowhere to keep them yet, so they live in this
 * browser's localStorage; the CSV export is the record to keep as evidence.
 */
@Injectable({ providedIn: 'root' })
export class ReviewStore {
  private readonly session = inject(ZbSessionService);
  private readonly storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage;

  readonly cycle = signal<ReviewCycle>(this.fresh());
  readonly decided = computed(() => Object.keys(this.cycle().decisions).length);
  readonly flagged = computed(() => Object.values(this.cycle().decisions).filter((d) => d.decision === 'flag').length);

  constructor() {
    // Each org has its own cycle: load it whenever the org changes.
    effect(() => {
      const orgId = this.orgId();
      this.cycle.set(orgId ? this.read(orgId) : this.fresh());
    });
  }

  decide(memberId: string, decision: Decision, note?: string): void {
    const by = this.session.user()?.name ?? 'unknown';
    this.update((c) => ({ ...c, decisions: { ...c.decisions, [memberId]: { decision, note: note?.trim() || undefined, by, at: new Date().toISOString() } } }));
  }

  clear(memberId: string): void {
    this.update((c) => {
      const decisions = { ...c.decisions };
      delete decisions[memberId];
      return { ...c, decisions };
    });
  }

  /** Start over: every member is undecided again. */
  startNewCycle(): void {
    this.update(() => this.fresh());
  }

  /** The review as CSV: one row per member, with the decision, who made it and when. */
  toCsv(members: MemberRow[]): string {
    const decisions = this.cycle().decisions;
    const header = ['Name', 'Email', 'Type', 'Status', 'Enabled', 'Groups', 'Roles', 'Decision', 'Note', 'Decided by', 'Decided at'];
    const lines = members.map((m) => {
      const d = decisions[m.id];
      return [
        m.name, m.email, TYPE_LABELS[m.type] ?? m.type, m.status, m.enabled ? 'yes' : 'no',
        m.groups.join('; '), m.roles.join('; '),
        d ? (d.decision === 'keep' ? 'Keep' : 'Flag') : 'Not reviewed', d?.note ?? '', d?.by ?? '', d?.at ?? '',
      ].map(csvCell).join(',');
    });
    return [`# Access review started ${this.cycle().startedAt}, exported ${new Date().toISOString()}`, header.join(','), ...lines].join('\n');
  }

  private orgId(): string | null {
    const org = this.session.org() as unknown as { id?: unknown } | undefined;
    return org?.id ? String(org.id) : null;
  }

  private update(fn: (c: ReviewCycle) => ReviewCycle): void {
    const next = fn(this.cycle());
    this.cycle.set(next);
    const orgId = this.orgId();
    if (orgId) this.storage?.setItem(KEY_PREFIX + orgId, JSON.stringify(next));
  }

  private read(orgId: string): ReviewCycle {
    try {
      const raw = this.storage?.getItem(KEY_PREFIX + orgId);
      const parsed = raw ? (JSON.parse(raw) as ReviewCycle) : null;
      return parsed?.decisions ? parsed : this.fresh();
    } catch {
      return this.fresh();
    }
  }

  private fresh(): ReviewCycle {
    return { startedAt: new Date().toISOString(), decisions: {} };
  }
}

function csvCell(value: string): string {
  // Quote every cell; double quotes inside; and keep spreadsheet formulas from running.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Download text as a file. */
export function download(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
