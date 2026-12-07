import { errorText, isStale, relative, toRow, type PipelineRow } from './pipelines';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-04T12:00:00Z');

function row(over: Partial<PipelineRow> = {}): PipelineRow {
  return {
    id: 'p1', name: 'P', boundaryName: 'B', productName: '', productImageUrl: null, health: 'ok', adminStatus: 'on',
    successRate: 100, jobCount: 3, lastRunAt: null, lastRunStatus: null, lastError: null,
    lastSuccessAt: new Date(NOW - DAY), nextRunAt: null, frequency: 'daily', ...over,
  };
}

describe('pipelines helpers', () => {
  it('reads a pipeline from the SDK into a row', () => {
    const r = toRow({
      id: { toString: () => 'p1' }, name: 'GitHub repos', boundary: { name: 'Prod' }, productName: 'GitHub',
      executionStatus: { toString: () => 'error' }, adminStatus: { toString: () => 'on' }, frequency: { toString: () => 'daily' },
      pipelineJobCount: 4, successRate: 75,
      lastPipelineJob: { timestamp: '2026-12-04T10:00:00Z', status: { toString: () => 'failed' }, jobError: { message: 'Token expired' } },
    } as never);
    expect(r).toMatchObject({ id: 'p1', boundaryName: 'Prod', health: 'error', adminStatus: 'on', successRate: 75, lastError: 'Token expired' });
    expect(r.lastRunAt?.toISOString()).toBe('2026-12-04T10:00:00.000Z');
  });

  it('treats an unknown or missing execution status as never run, and no runs as no success rate', () => {
    expect(toRow({ id: 'x', name: 'x', pipelineJobCount: 0, successRate: 0 } as never)).toMatchObject({ health: 'never_run', successRate: null });
  });

  it('takes the error message, else its key', () => {
    expect(errorText({ message: ' boom ' })).toBe('boom');
    expect(errorText({ key: 'err.timeout' })).toBe('err.timeout');
    expect(errorText({})).toBeNull();
    expect(errorText('nope')).toBeNull();
  });

  it('says how long ago or how soon', () => {
    expect(relative(new Date(NOW - 3 * 3_600_000), NOW)).toBe('3h ago');
    expect(relative(new Date(NOW + 2 * DAY), NOW)).toBe('in 2d');
    expect(relative(new Date(NOW - 10_000), NOW)).toBe('1m ago');
    expect(relative(null, NOW)).toBe('—');
  });

  it('calls an active pipeline stale after a week without a success, or when it never succeeded', () => {
    expect(isStale(row(), NOW)).toBe(false);
    expect(isStale(row({ lastSuccessAt: new Date(NOW - 8 * DAY) }), NOW)).toBe(true);
    expect(isStale(row({ lastSuccessAt: null }), NOW)).toBe(true);
    expect(isStale(row({ lastSuccessAt: null, adminStatus: 'off' }), NOW)).toBe(false);
    expect(isStale(row({ lastSuccessAt: null, jobCount: 0 }), NOW)).toBe(false);
  });
});
