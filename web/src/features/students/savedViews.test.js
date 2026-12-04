import { describe, expect, it } from 'vitest';
import { filtersForView, loadViews, matchesView, presetViews, storeViews, viewFromFilters } from './savedViews.js';

const memoryStorage = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
};

describe('presetViews', () => {
  it('offers the unassigned view only to admins', () => {
    expect(presetViews(true).map((view) => view.id)).toEqual(['all', 'high', 'unassigned-high']);
    expect(presetViews(false).map((view) => view.id)).toEqual(['all', 'high']);
  });
});

describe('matchesView', () => {
  const [all, high] = presetViews(true);

  it('treats the default sort and empty values as unset', () => {
    expect(matchesView({ q: '', risk: '', sort: '-riskScore', page: 3 }, all)).toBe(true);
    expect(matchesView({ risk: 'high' }, high)).toBe(true);
  });

  it('fails when any filter or the sort differs', () => {
    expect(matchesView({ risk: 'high', area: 'rural' }, high)).toBe(false);
    expect(matchesView({ risk: 'high', sort: 'name' }, high)).toBe(false);
  });
});

describe('viewFromFilters and filtersForView', () => {
  it('keeps only meaningful filters and round-trips them', () => {
    const view = { filters: viewFromFilters({ q: 'das', risk: '', area: 'rural', sort: '-riskScore', page: 2 }) };
    expect(view.filters).toEqual({ q: 'das', area: 'rural' });
    expect(filtersForView(view)).toEqual({ q: 'das', risk: '', area: 'rural', income: '', counselor: '', sort: '' });
  });
});

describe('loadViews and storeViews', () => {
  it('stores views per user', () => {
    const storage = memoryStorage();
    const views = [{ id: 'v1', name: 'Rural, high', filters: { risk: 'high', area: 'rural' } }];
    storeViews(7, views, storage);
    expect(loadViews(7, storage)).toEqual(views);
    expect(loadViews(8, storage)).toEqual([]);
  });

  it('ignores corrupt or unavailable storage', () => {
    const storage = memoryStorage();
    storage.setItem('sdas:student-views:7', '{not json');
    expect(loadViews(7, storage)).toEqual([]);
    storage.setItem('sdas:student-views:7', JSON.stringify([{ id: 'x' }, { id: 'y', name: 'Y', filters: {} }]));
    expect(loadViews(7, storage)).toEqual([{ id: 'y', name: 'Y', filters: {} }]);
    expect(loadViews(7, undefined)).toEqual([]);
    expect(() => storeViews(7, [], undefined)).not.toThrow();
  });
});
