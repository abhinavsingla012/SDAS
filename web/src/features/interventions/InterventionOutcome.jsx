import { useMutation, useQueryClient } from '@tanstack/react-query';
import { analyticsKey } from '../../api/analytics.js';
import { interventionKeys, updateInterventionOutcome } from '../../api/interventions.js';
import { FormError } from '../../design/components/FormError.jsx';
import styles from './InterventionsPage.module.css';

const labels = { '': 'Not rated', improved: 'Improved', no_change: 'No change', worse: 'Worse' };

export function InterventionOutcome({ item }) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: updateInterventionOutcome,
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: interventionKeys.all }),
      client.invalidateQueries({ queryKey: analyticsKey }),
    ]),
  });

  const value = (mutation.isPending ? mutation.variables.outcome : item.outcome) ?? '';

  return (
    <div>
      <select
        className={styles.outcomeSelect}
        aria-label={`Outcome for ${item.studentName}, intervention ${item.id}`}
        value={value}
        disabled={mutation.isPending}
        onChange={(event) => mutation.mutate({ id: item.id, outcome: event.target.value || null })}
      >
        {Object.entries(labels).map(([option, label]) => <option key={option} value={option}>{label}</option>)}
      </select>
      <FormError error={mutation.error} />
    </div>
  );
}
