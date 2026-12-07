import type { ZerobiasClientApi } from '@zerobias-com/zerobias-client';
import type { PipelineExtended } from '@zerobias-com/platform-sdk';

/** A pipeline's health, from its execution status: how its runs have been going. */
export type PipelineHealth = 'ok' | 'warning' | 'error' | 'never_run';

export const HEALTH_LABELS: Record<PipelineHealth, string> = {
  ok: 'Healthy',
  warning: 'Warning',
  error: 'Failing',
  never_run: 'Never run',
};

/** Colors for charts only; text and chips use the theme's status styles. */
export const HEALTH_COLORS: Record<PipelineHealth, string> = {
  ok: '#43a047',
  warning: '#fb8c00',
  error: '#e53935',
  never_run: '#90a4ae',
};

/** A pipeline as the pages use it: plain strings and numbers, read once from the SDK's classes. */
export interface PipelineRow {
  id: string;
  name: string;
  boundaryName: string;
  productName: string;
  productImageUrl: string | null;
  health: PipelineHealth;
  adminStatus: string;
  successRate: number | null;
  jobCount: number;
  lastRunAt: Date | null;
  lastRunStatus: string | null;
  lastError: string | null;
  lastSuccessAt: Date | null;
  nextRunAt: Date | null;
  frequency: string;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

/** Every pipeline in the org (up to 2,000), newest pages first as the server returns them. */
export async function loadAllPipelines(api: ZerobiasClientApi): Promise<PipelineRow[]> {
  const pipelineApi = api.platformClient.getPipelineApi();
  const rows: PipelineRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await pipelineApi.list(page, PAGE_SIZE);
    rows.push(...result.items.map(toRow));
    if (result.items.length < PAGE_SIZE) break;
  }
  return rows;
}

export function toRow(p: PipelineExtended): PipelineRow {
  const last = p.lastPipelineJob;
  const health = String(p.executionStatus ?? 'never_run') as PipelineHealth;
  return {
    id: String(p.id),
    name: p.name,
    boundaryName: p.boundary?.name ?? '',
    productName: p.productName ?? p.suggestedProductName ?? '',
    productImageUrl: (p.productImageUrl ?? p.productLogo) ? String(p.productImageUrl ?? p.productLogo) : null,
    health: health in HEALTH_LABELS ? health : 'never_run',
    adminStatus: String(p.adminStatus ?? ''),
    successRate: p.pipelineJobCount ? (p.successRate ?? null) : null,
    jobCount: Number(p.pipelineJobCount ?? 0),
    lastRunAt: toDate(last?.timestamp),
    lastRunStatus: last?.status ? String(last.status) : null,
    lastError: errorText(last?.jobError),
    lastSuccessAt: toDate(p.lastSuccessfulPipelineJob?.timestamp),
    nextRunAt: toDate(p.nextScheduledRun),
    frequency: String(p.frequency ?? ''),
  };
}

/** A job's error as one line: its message, else its key, else nothing. */
export function errorText(jobError: unknown): string | null {
  if (!jobError || typeof jobError !== 'object') return null;
  const e = jobError as Record<string, unknown>;
  const text = e['message'] ?? e['msg'] ?? e['error'] ?? e['key'];
  return typeof text === 'string' && text.trim() ? text.trim() : null;
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "5m ago", "3h ago", "2d ago"; "in 4h" for the future. */
export function relative(date: Date | null, now = Date.now()): string {
  if (!date) return '—';
  const diff = date.getTime() - now;
  const abs = Math.abs(diff);
  const units: [number, string][] = [[86_400_000, 'd'], [3_600_000, 'h'], [60_000, 'm']];
  const [size, unit] = units.find(([ms]) => abs >= ms) ?? [60_000, 'm'];
  const n = Math.max(1, Math.round(abs / size));
  return diff < 0 ? `${n}${unit} ago` : `in ${n}${unit}`;
}

/** Days since a pipeline last succeeded counts as stale past this. */
export const STALE_DAYS = 7;

/** An active pipeline that hasn't succeeded within STALE_DAYS, or has run but never succeeded. */
export function isStale(row: PipelineRow, now = Date.now()): boolean {
  if (row.adminStatus !== 'on' || row.jobCount === 0) return false;
  if (!row.lastSuccessAt) return true;
  return now - row.lastSuccessAt.getTime() > STALE_DAYS * 86_400_000;
}
