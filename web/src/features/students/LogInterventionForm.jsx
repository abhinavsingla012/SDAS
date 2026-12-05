import { analyticsKey } from '../../api/analytics.js';
import { followUpDateBounds } from '../../lib/localDate.js';
import { followUpKeys } from '../../api/followUps.js';
import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createIntervention, interventionKeys } from '../../api/interventions.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import styles from './StudentDetailPage.module.css';

export function LogInterventionForm({ studentId, suggestedType }) {
  const queryClient = useQueryClient();
  const formRef = useRef(null);

  const mutation = useMutation({
    mutationFn: createIntervention,
    onSuccess: () => {
      formRef.current.reset();
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: interventionKeys.all }),
        queryClient.invalidateQueries({ queryKey: analyticsKey }),
        queryClient.invalidateQueries({ queryKey: followUpKeys.all }),
      ]);
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutation.mutate({
      studentId,
      type: form.get('type'),
      note: form.get('note'),
      followUpDate: form.get('followUpDate') || undefined,
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={styles.form}>
      <Field as="select" label="Type" name="type" defaultValue={suggestedType}>
        {Object.entries(INTERVENTION_TYPE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {value === suggestedType ? `${label} (suggested)` : label}
          </option>
        ))}
      </Field>
      <Field as="textarea" label="Note" name="note" required minLength={10} maxLength={2000} placeholder="What was discussed or agreed?" />
      <Field label="Follow up on" name="followUpDate" type="date" {...followUpDateBounds()} />
      <FormError error={mutation.error} />
      <div className={styles.formActions}>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Log intervention'}
        </Button>
        {mutation.isSuccess && <span role="status">Logged.</span>}
      </div>
    </form>
  );
}
