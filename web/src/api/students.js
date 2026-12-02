import { queryOptions } from '@tanstack/react-query';
import { request, withQuery } from './client.js';

export const studentKeys = {
  all: ['students'],
  list: (params) => ['students', 'list', params],
  detail: (id) => ['students', 'detail', id],
  riskHistory: (id) => ['students', 'detail', id, 'risk-history'],
};

export const studentListQuery = (params) =>
  queryOptions({
    queryKey: studentKeys.list(params),
    queryFn: () => request(withQuery('/students', params)),
  });

export const studentQuery = (id) =>
  queryOptions({
    queryKey: studentKeys.detail(id),
    queryFn: async () => (await request(`/students/${id}`)).data,
  });

export const riskHistoryQuery = (id) =>
  queryOptions({
    queryKey: studentKeys.riskHistory(id),
    queryFn: async () => (await request(`/students/${id}/risk-history`)).data,
  });

export async function updateStudentMetrics(id, metrics) {
  return (await request(`/students/${id}`, { method: 'PATCH', body: metrics })).data;
}
