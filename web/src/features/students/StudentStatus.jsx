import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { studentKeys, updateStudentStatus } from '../../api/students.js';
import { userKeys } from '../../api/users.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import { formatDate } from '../../lib/formatDate.js';
import { ENROLLMENT_LABELS } from './enrollmentStatuses.js';
import styles from './StudentDetailPage.module.css';

export function StudentStatus({ student }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const current = student.enrollmentStatus ?? 'enrolled';
  const mutation = useMutation({
    mutationFn: (payload) => updateStudentStatus(student.id, payload),
    onSuccess: () => {
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: studentKeys.all });
      queryClient.invalidateQueries({ queryKey: userKeys.counselors });
    },
  });

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = form.get('date');
    mutation.mutate({
      status: form.get('status'),
      date: date ? new Date(`${date}T00:00:00`).toISOString() : undefined,
    });
  }

  return (
    <div className={styles.form}>
      {current !== 'enrolled' && (
        <p className={styles.muted}>
          {ENROLLMENT_LABELS[current]}
          {student.statusChangedAt && ` · ${formatDate(student.statusChangedAt)}`}
          {student.riskScoreAtExit != null && ` · was ${student.riskScoreAtExit}, ${student.riskLevelAtExit}`}
        </p>
      )}
      <div>
        <Button variant="secondary" onClick={() => { mutation.reset(); setOpen(true); }}>
          Update status
        </Button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Update status">
        <form className={styles.form} onSubmit={submit}>
          <Field as="select" label="Status" name="status" defaultValue="" required>
            <option value="" disabled>Choose a status</option>
            {Object.entries(ENROLLMENT_LABELS).filter(([value]) => value !== current).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Field>
          <Field label="Date (optional)" name="date" type="date" max={new Date().toLocaleDateString('en-CA')} />
          <FormError error={mutation.error} />
          <div className={styles.formActions}>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save status'}</Button>
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
