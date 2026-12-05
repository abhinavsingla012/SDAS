import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { followUpKeys } from '../../api/followUps.js';
import { studentKeys } from '../../api/students.js';
import { applyAssignmentPlan, assignmentPlanQuery, userKeys } from '../../api/users.js';
import { RiskBadge } from '../../design/components/Badge.jsx';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { toast } from '../../design/toast.js';
import styles from './AssignmentPlanDialog.module.css';

const plural = (count, word) => `${count} ${count === 1 ? word : `${word}s`}`;

export function chosenAssignments(students, choices) {
  return students
    .filter(({ id }) => choices[id] !== null)
    .map(({ id }) => ({ studentId: id, counselorId: choices[id] }));
}

export function caseloadsAfter(counselors, students, choices) {
  return counselors.map((counselor) => {
    const added = students.filter(({ id }) => choices[id] === counselor.id);
    return {
      ...counselor,
      assignedAfter: counselor.assignedCount + added.length,
      highRiskAfter: counselor.highRiskCount + added.filter(({ riskLevel }) => riskLevel === 'high').length,
    };
  });
}

export function AssignmentPlanDialog({ onClose }) {
  const plan = useQuery(assignmentPlanQuery());
  const [rebuilt, setRebuilt] = useState(false);
  return (
    <Modal open wide title="Suggest assignments" onClose={onClose}>
      {plan.isPending && <Spinner label="Building suggestions" />}
      <FormError error={plan.error} />
      {rebuilt && (
        <p role="status" className={styles.notice}>
          Some of these students were assigned or left in the meantime, so the suggestions were rebuilt.
        </p>
      )}
      {plan.data && (
        <PlanForm
          key={plan.dataUpdatedAt}
          plan={plan.data}
          onClose={onClose}
          onStale={() => {
            setRebuilt(true);
            plan.refetch();
          }}
        />
      )}
    </Modal>
  );
}

export function PlanForm({ plan, onClose, onStale }) {
  const { counselors, students, unassignedTotal } = plan;
  const queryClient = useQueryClient();
  const [choices, setChoices] = useState(() => Object.fromEntries(students.map(({ id, counselorId }) => [id, counselorId])));
  const assignments = chosenAssignments(students, choices);

  const mutation = useMutation({
    mutationFn: applyAssignmentPlan,
    onSuccess: ({ assigned, counselors: counselorCount }) => {
      queryClient.invalidateQueries({ queryKey: followUpKeys.all });
      queryClient.invalidateQueries({ queryKey: studentKeys.all });
      queryClient.invalidateQueries({ queryKey: userKeys.all });
      toast({
        title: 'Counselors assigned',
        message: `${plural(assigned, 'student')} across ${plural(counselorCount, 'counselor')}.`,
        tone: 'success',
      });
      onClose();
    },
    onError: (error) => error.status === 409 && onStale(),
  });

  if (!counselors.length || !students.length) {
    return (
      <>
        <p>{counselors.length ? 'Every enrolled student has a counselor.' : 'Add a counselor before assigning students.'}</p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <p className={styles.intro}>
        Highest risk first, each student goes to the counselor with the lightest caseload at that point, counting a
        high-risk student as 3, medium as 2 and low as 1. Change or skip any row before assigning.
        {unassignedTotal > students.length &&
          ` These are the ${students.length} highest-risk of ${unassignedTotal} students without a counselor; suggest again for the rest.`}
      </p>

      <table className={styles.caseloads}>
        <thead>
          <tr>
            <th scope="col">Counselor</th>
            <th scope="col">Students</th>
            <th scope="col">High risk</th>
          </tr>
        </thead>
        <tbody>
          {caseloadsAfter(counselors, students, choices).map((counselor) => (
            <tr key={counselor.id}>
              <th scope="row">{counselor.name}</th>
              <td>{counselor.assignedCount} → <b>{counselor.assignedAfter}</b></td>
              <td>{counselor.highRiskCount} → <b>{counselor.highRiskAfter}</b></td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className={styles.students}>
        {students.map((student) => (
          <li key={student.id}>
            <div>
              <p className={styles.name}>{student.name}</p>
              <p className={styles.meta}>
                <RiskBadge level={student.riskLevel} /> {student.riskScore} · Grade {student.grade}
              </p>
            </div>
            <Field
              as="select"
              label={`Counselor for ${student.name}`}
              hideLabel
              value={choices[student.id] ?? ''}
              onChange={(event) => {
                const { value } = event.target;
                setChoices((current) => ({ ...current, [student.id]: value === '' ? null : Number(value) }));
              }}
            >
              {counselors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              <option value="">Skip</option>
            </Field>
          </li>
        ))}
      </ul>

      <FormError error={mutation.error} />
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!assignments.length || mutation.isPending} onClick={() => mutation.mutate(assignments)}>
          {mutation.isPending ? 'Assigning…' : `Assign ${plural(assignments.length, 'student')}`}
        </Button>
      </div>
    </>
  );
}
