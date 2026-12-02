import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

export const DEFAULT_SORT = '-riskScore';
const FILTER_KEYS = ['q', 'risk', 'area', 'income', 'counselor'];

export function useStudentFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = {
    q: searchParams.get('q') ?? '',
    risk: searchParams.get('risk') ?? '',
    area: searchParams.get('area') ?? '',
    income: searchParams.get('income') ?? '',
    counselor: searchParams.get('counselor') ?? '',
    sort: searchParams.get('sort') ?? DEFAULT_SORT,
    page: Number(searchParams.get('page')) || 1,
  };

  const update = useCallback(
    (changes, { replace = 'q' in changes } = {}) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(changes)) {
            if (value === '' || value === null || value === undefined) next.delete(key);
            else next.set(key, value);
          }
          if (!('page' in changes)) next.delete('page');
          return next;
        },
        { replace }
      );
    },
    [setSearchParams]
  );

  const clear = useCallback(() => update(Object.fromEntries(FILTER_KEYS.map((key) => [key, '']))), [update]);

  const hasFilters = FILTER_KEYS.some((key) => filters[key]);

  return { filters, update, clear, hasFilters };
}
