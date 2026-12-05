import { followUpKeys } from '../../api/followUps.js';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { studentKeys } from '../../api/students.js';
import { assignCounselor, userKeys } from '../../api/users.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import styles from './StudentDetailPage.module.css';

export function AssignCounselorForm({ student, counselors }) {
  const queryClient = useQueryClient();
  const current = String(student.assignedCounselorId ?? '');
  const [selected, setSelected] = useState(current);

  const mutation = useMutation({
    mutationFn: assignCounselor,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: followUpKeys.all }),
        queryClient.invalidateQueries({ queryKey: studentKeys.all }),
        queryClient.invalidateQueries({ queryKey: userKeys.all }),
      ]),
  });

  function handleSubmit(event) {
    event.preventDefault();
    mutation.mutate({ studentId: student.id, counselorId: selected ? Number(selected) : null });
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <Field as="select" label="Counselor" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Unassigned</option>
        {counselors.map((counselor) => (
          <option key={counselor.id} value={counselor.id}>
            {counselor.name}
          </option>
        ))}
      </Field>
      <FormError error={mutation.error} />
      <div className={styles.formActions}>
        <Button type="submit" variant="secondary" disabled={mutation.isPending || selected === current}>
          {mutation.isPending ? 'Saving…' : 'Save assignment'}
        </Button>
        {mutation.isSuccess && selected === current && <span role="status">Saved.</span>}
      </div>
    </form>
  );
}
