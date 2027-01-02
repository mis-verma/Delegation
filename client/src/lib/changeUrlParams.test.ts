import { afterEach, expect, it, vi } from 'vitest';
import { changeUrlParams } from './changeUrlParams';

afterEach(() => vi.unstubAllGlobals());

it('keeps the first of two changes made one after the other', () => {
  const location = { search: '?tab=departments&status=active&store=s1' };
  vi.stubGlobal('window', { location });
  const go = (next: URLSearchParams) => { location.search = `?${next}`; };
  changeUrlParams(go, (p) => p.delete('status'));
  changeUrlParams(go, (p) => p.delete('store'));
  expect(location.search).toBe('?tab=departments');
});
