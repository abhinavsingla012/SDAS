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

export async function exportStudents(params) {
  const response = await request(withQuery('/students/export', params), { raw: true });
  const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1];
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'students.csv';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export async function updateStudentStatus(id, payload) {
  return (await request(`/students/${id}/status`, { method: 'PATCH', body: payload })).data;
}

export async function importStudents(csv, dryRun) {
  const { data } = await request(withQuery('/students/import', { dryRun }), {
    method: 'POST',
    contentType: 'text/csv',
    body: csv,
  });
  return data;
}
