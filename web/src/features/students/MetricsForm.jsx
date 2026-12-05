import { followUpKeys } from '../../api/followUps.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { studentKeys, updateStudentMetrics } from '../../api/students.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import styles from './StudentDetailPage.module.css';

export function MetricsForm({ student }) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (metrics) => updateStudentMetrics(student.id, metrics),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: studentKeys.all }),
      queryClient.invalidateQueries({ queryKey: followUpKeys.all }),
    ]),
  });

  function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutation.mutate({
      attendance: Number(form.get('attendance')),
      gpa: Number(form.get('gpa')),
      grade: Number(form.get('grade')),
    });
  }

  return (
    <form key={student.updatedAt} onSubmit={handleSubmit} className={styles.form}>
      <p className={styles.muted}>Saving recalculates the risk score and adds a point to the trend.</p>
      <div className={styles.formRow}>
        <Field label="Attendance (%)" name="attendance" type="number" min={0} max={100} step={0.1} required defaultValue={student.attendance} />
        <Field label="GPA" name="gpa" type="number" min={0} max={10} step={0.1} required defaultValue={student.gpa} />
        <Field label="Grade" name="grade" type="number" min={1} max={12} step={1} required defaultValue={student.grade} />
      </div>
      <FormError error={mutation.error} />
      <div className={styles.formActions}>
        <Button type="submit" variant="secondary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Update metrics'}
        </Button>
        {mutation.isSuccess && <span role="status">Saved.</span>}
      </div>
    </form>
  );
}
