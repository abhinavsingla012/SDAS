import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { caseloadsAfter, chosenAssignments, PlanForm } from './AssignmentPlanDialog.jsx';

const counselors = [
  { id: 3, name: 'Priya', assignedCount: 0, highRiskCount: 0 },
  { id: 2, name: 'Rahul', assignedCount: 4, highRiskCount: 1 },
];
const students = [
  { id: 10, name: 'Asha', grade: 8, riskScore: 80, riskLevel: 'high', counselorId: 3 },
  { id: 11, name: 'Kabir', grade: 9, riskScore: 70, riskLevel: 'high', counselorId: 2 },
  { id: 12, name: 'Meera', grade: 9, riskScore: 40, riskLevel: 'medium', counselorId: 3 },
];

const render = (plan) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}>
    <PlanForm plan={plan} onClose={() => {}} onStale={() => {}} />
  </QueryClientProvider>,
);

test('caseloads after count only the chosen students and their high-risk share', () => {
  const after = caseloadsAfter(counselors, students, { 10: 3, 11: null, 12: 2 });
  expect(after.map(({ id, assignedAfter, highRiskAfter }) => [id, assignedAfter, highRiskAfter])).toEqual([
    [3, 1, 1],
    [2, 5, 1],
  ]);
});

test('skipped students are left out of the assignments', () => {
  expect(chosenAssignments(students, { 10: 2, 11: null, 12: 3 })).toEqual([
    { studentId: 10, counselorId: 2 },
    { studentId: 12, counselorId: 3 },
  ]);
});

test('preselects each suggestion and counts the students to assign', () => {
  const html = render({ counselors, students, unassignedTotal: 3 });
  expect(html.match(/<option value="3" selected="">Priya<\/option>/g)).toHaveLength(2);
  expect(html).toContain('<option value="2" selected="">Rahul</option>');
  expect(html).toContain('0 → <b>2</b>');
  expect(html).toContain('Assign 3 students');
  expect(html).not.toContain('suggest again');
});

test('says when more students remain than the plan covers', () => {
  expect(render({ counselors, students, unassignedTotal: 140 }))
    .toContain('These are the 3 highest-risk of 140 students without a counselor; suggest again for the rest.');
});

test('explains an empty plan instead of showing a form', () => {
  expect(render({ counselors: [], students, unassignedTotal: 3 })).toContain('Add a counselor before assigning students.');
  expect(render({ counselors, students: [], unassignedTotal: 0 })).toContain('Every enrolled student has a counselor.');
});
