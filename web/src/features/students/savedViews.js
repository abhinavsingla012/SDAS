import { DEFAULT_SORT } from './useStudentFilters.js';

export const VIEW_KEYS = ['q', 'risk', 'area', 'income', 'counselor', 'sort'];

export function presetViews(isAdmin) {
  return [
    { id: 'all', name: 'All students', filters: {} },
    { id: 'high', name: 'High risk', filters: { risk: 'high' } },
    ...(isAdmin ? [{ id: 'unassigned-high', name: 'Unassigned, high', filters: { risk: 'high', counselor: 'none' } }] : []),
  ];
}

const normalise = (filters) =>
  Object.fromEntries(VIEW_KEYS.map((key) => [key, filters[key] || (key === 'sort' ? DEFAULT_SORT : '')]));

export function viewFromFilters(filters) {
  return Object.fromEntries(Object.entries(normalise(filters)).filter(([key, value]) => value && !(key === 'sort' && value === DEFAULT_SORT)));
}

export function matchesView(filters, view) {
  const current = normalise(filters);
  const wanted = normalise(view.filters);
  return VIEW_KEYS.every((key) => current[key] === wanted[key]);
}

export function filtersForView(view) {
  return Object.fromEntries(VIEW_KEYS.map((key) => [key, view.filters[key] ?? '']));
}

const storageKey = (userId) => `sdas:student-views:${userId}`;

export function loadViews(userId, storage = globalThis.localStorage) {
  try {
    const views = JSON.parse(storage.getItem(storageKey(userId)));
    return Array.isArray(views) ? views.filter((view) => view?.id && view?.name && view?.filters) : [];
  } catch {
    return [];
  }
}

export function storeViews(userId, views, storage = globalThis.localStorage) {
  try {
    storage.setItem(storageKey(userId), JSON.stringify(views));
  } catch {
    // Storage can be full or blocked (private mode); the views just won't persist.
  }
}
