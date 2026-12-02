import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createCounselor, userKeys } from '../../api/users.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import styles from './CounselorsPage.module.css';

export function AddCounselorDialog({ open, onClose }) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: createCounselor,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: userKeys.all });
      close();
    },
  });

  function close() {
    mutation.reset();
    onClose();
  }

  function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutation.mutate({ name: form.get('name'), email: form.get('email'), password: form.get('password') });
  }

  return (
    <Modal open={open} onClose={close} title="Add a counselor">
      <form onSubmit={handleSubmit} className={styles.dialogForm}>
        <Field label="Full name" name="name" required autoComplete="off" />
        <Field label="Email" name="email" type="email" required autoComplete="off" />
        <Field label="Initial password" name="password" type="password" required minLength={8} autoComplete="new-password" />
        <p className={styles.hint}>At least 8 characters. Share it with the counselor securely.</p>
        <FormError error={mutation.error} />
        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating…' : 'Create account'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
