import { windowFor, type ScorePeriod } from '../dashboard/scorePeriods';

export type FillTab = 'person' | 'checklist' | 'compliance';

type Place = { store: string; department: string };
type Shared = Place & { period: string | null; offset: string };

/** By person has no Day or Quarter, and By checklist has no All, so those land on the nearest view the other tab has. */
const PERIOD_ON: Record<'person' | 'checklist', Record<string, string>> = {
  person: { day: 'week', week: 'week', month: 'month', quarter: 'month', year: 'year' },
  checklist: { week: 'week', month: 'month', year: 'year', all: 'year' },
};

const readShared = (tab: FillTab, p: URLSearchParams): Shared => {
  if (tab === 'person') return { store: p.get('store') ?? '', department: p.get('dept') ?? '', period: p.get('scope') ?? 'month', offset: p.get('back') ?? '0' };
  if (tab === 'checklist') return { store: p.get('storeId') ?? '', department: p.get('departmentId') ?? '', period: p.get('period') ?? 'week', offset: p.get('offset') ?? '0' };
  return { store: p.get('store') ?? '', department: '', period: null, offset: '0' };
};

const setOrDrop = (p: URLSearchParams, key: string, value: string) => {
  if (value) p.set(key, value);
  else p.delete(key);
};

/**
 * The address of the next tab with the same store, department and period. The search is left behind: one tab looks up
 * people and the other looks up checklists.
 */
export const carryFilters = (from: FillTab, to: FillTab, current: URLSearchParams, today: string): URLSearchParams => {
  const shared = readShared(from, current);
  if (to === 'compliance') {
    const next = new URLSearchParams();
    setOrDrop(next, 'store', shared.store);
    if (shared.period && shared.period !== 'all') {
      const range = windowFor(shared.period as ScorePeriod, Number(shared.offset) || 0, today);
      next.set('from', range.from);
      next.set('to', range.to < today ? range.to : today);
    }
    return next;
  }
  const next = from === 'compliance' ? new URLSearchParams() : new URLSearchParams(current);
  next.delete('q');
  if (to === 'checklist') next.set('by', 'checklist');
  else next.delete('by');
  const keys = to === 'person'
    ? { store: 'store', department: 'dept', period: 'scope', offset: 'back' }
    : { store: 'storeId', department: 'departmentId', period: 'period', offset: 'offset' };
  setOrDrop(next, keys.store, shared.store);
  setOrDrop(next, keys.department, shared.department);
  if (shared.period) {
    const period = PERIOD_ON[to][shared.period] ?? 'month';
    next.set(keys.period, period);
    setOrDrop(next, keys.offset, period === shared.period && shared.offset !== '0' ? shared.offset : '');
  }
  return next;
};
