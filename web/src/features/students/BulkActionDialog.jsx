import { followUpDateBounds } from '../../lib/localDate.js';
import { followUpKeys } from '../../api/followUps.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createInterventionsBulk, interventionKeys } from '../../api/interventions.js';
import { studentKeys } from '../../api/students.js';
import { assignCounselorBulk, userKeys } from '../../api/users.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import styles from './StudentDetailPage.module.css';

export function BulkActionDialog({ action, studentIds, counselors, onClose, onSuccess }) {
  const assigning = action === 'assign';
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: assigning ? assignCounselorBulk : createInterventionsBulk,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: followUpKeys.all });
      queryClient.invalidateQueries({ queryKey: studentKeys.all });
      queryClient.invalidateQueries({ queryKey: assigning ? userKeys.all : interventionKeys.all });
    },
  });

  function reportSuccess(result) {
    if (!assigning) {
      onSuccess(`Logged ${result.length} ${result.length === 1 ? 'intervention' : 'interventions'}.`);
      return;
    }
    const updated = result.updated.length;
    const unchanged = result.unchanged.length;
    const message = `Updated ${updated} counselor ${updated === 1 ? 'assignment' : 'assignments'}.`;
    onSuccess(unchanged ? `${message} ${unchanged} already had this assignment.` : message);
  }

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const counselor = form.get('counselorId');
    const payload = assigning
      ? { studentIds, counselorId: counselor === '' ? null : Number(counselor) }
      : {
          studentIds,
          type: form.get('type'),
          note: form.get('note'),
          followUpDate: form.get('followUpDate') || undefined,
        };
    mutation.mutate(payload, { onSuccess: reportSuccess });
  }

  return (
    <Modal open title={assigning ? 'Assign counselor' : 'Log intervention'} onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        {assigning ? (
          <Field as="select" label="Counselor" name="counselorId">
            {counselors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            <option value="">Unassigned</option>
          </Field>
        ) : (
          <>
            <Field as="select" label="Type" name="type">
              {Object.entries(INTERVENTION_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Field>
            <Field as="textarea" label="Note" name="note" required minLength={10} maxLength={2000} placeholder="What was discussed or agreed?" />
            <Field label="Follow up on" name="followUpDate" type="date" {...followUpDateBounds()} />
          </>
        )}
        <FormError error={mutation.error} />
        <div className={styles.formActions}>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : assigning ? 'Assign counselor' : 'Log intervention'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
