import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { request, withQuery } from './client.js';
import { studentKeys } from './students.js';

// Nested under the students key, so every mutation that invalidates students refreshes analytics too.
export const analyticsKey = [...studentKeys.all, 'analytics'];

export const analyticsOverviewQuery = (filters) =>
  queryOptions({
    queryKey: [...analyticsKey, 'overview', filters],
    queryFn: async () => (await request(withQuery('/analytics/overview', filters))).data,
    placeholderData: keepPreviousData,
  });

export const attendanceSimulationQuery = (filters, gain) =>
  queryOptions({
    queryKey: [...analyticsKey, 'attendance-simulation', filters, gain],
    queryFn: async () => (await request(withQuery('/analytics/attendance-simulation', { ...filters, gain }))).data,
    placeholderData: keepPreviousData,
  });

export const analyticsOutcomesQuery = (filters) =>
  queryOptions({
    queryKey: [...analyticsKey, 'outcomes', filters],
    queryFn: async () => (await request(withQuery('/analytics/outcomes', filters))).data,
  });

export const analyticsInterventionsQuery = (filters) =>
  queryOptions({
    queryKey: [...analyticsKey, 'interventions', filters],
    queryFn: async () => (await request(withQuery('/analytics/interventions', filters))).data,
  });
