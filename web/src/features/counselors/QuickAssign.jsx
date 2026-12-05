import { followUpKeys } from '../../api/followUps.js';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { studentKeys } from '../../api/students.js';
import { assignCounselor, userKeys } from '../../api/users.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import styles from './CounselorsPage.module.css';

const RISK_LABELS = { high: 'high risk', medium: 'medium risk', low: 'low risk' };

export function QuickAssign({ counselor, unassigned }) {
  const queryClient = useQueryClient();
  const [studentId, setStudentId] = useState('');

  const mutation = useMutation({
    mutationFn: assignCounselor,
    onSuccess: async () => {
      setStudentId('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: followUpKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentKeys.all }),
        queryClient.invalidateQueries({ queryKey: userKeys.all }),
      ]);
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    mutation.mutate({ studentId: Number(studentId), counselorId: counselor.id });
  }

  return (
    <form onSubmit={handleSubmit} className={styles.assign}>
      <Field
        as="select"
        label={`Assign a student to ${counselor.name}`}
        hideLabel
        value={studentId}
        onChange={(event) => setStudentId(event.target.value)}
        disabled={unassigned.length === 0}
      >
        <option value="">{unassigned.length ? 'Choose a student' : 'No unassigned students'}</option>
        {unassigned.map((student) => (
          <option key={student.id} value={student.id}>
            {student.name} · {RISK_LABELS[student.riskLevel]} ({student.riskScore})
          </option>
        ))}
      </Field>
      <Button type="submit" variant="secondary" disabled={!studentId || mutation.isPending}>
        {mutation.isPending ? 'Assigning…' : 'Assign'}
      </Button>
      <FormError error={mutation.error} />
    </form>
  );
}
