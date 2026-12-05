import { queryOptions } from '@tanstack/react-query';
import { request } from './client.js';

export const userKeys = {
  all: ['users'],
  counselors: ['users', 'counselors'],
};

export const counselorsQuery = () =>
  queryOptions({
    queryKey: userKeys.counselors,
    queryFn: async () => (await request('/users/staff')).data,
    staleTime: 5 * 60_000,
  });

export async function assignCounselor({ studentId, counselorId }) {
  return (await request('/users/assign', { method: 'PATCH', body: { studentId, counselorId } })).data.student;
}

export async function createCounselor(payload) {
  return (await request('/users', { method: 'POST', body: { ...payload, role: 'counselor' } })).data;
}

export async function assignCounselorBulk(payload) {
  return (await request('/users/assign/bulk', { method: 'PATCH', body: payload })).data;
}

export const assignmentPlanQuery = () =>
  queryOptions({
    queryKey: ['assignment-plan'],
    queryFn: async () => (await request('/users/assign/plan')).data,
    staleTime: Infinity,
    gcTime: 0,
  });

export async function applyAssignmentPlan(assignments) {
  return (await request('/users/assign/plan', { method: 'PATCH', body: { assignments } })).data;
}
