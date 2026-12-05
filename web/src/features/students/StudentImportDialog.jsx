import { useMutation, useQueryClient } from '@tanstack/react-query';
import { followUpKeys } from '../../api/followUps.js';
import { importStudents, studentKeys } from '../../api/students.js';
import { Button } from '../../design/components/Button.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import { toast } from '../../design/toast.js';
import styles from './StudentImportDialog.module.css';

const fieldLabels = {
  name: 'Name',
  grade: 'Grade',
  attendance: 'Attendance (%)',
  gpa: 'GPA',
  area: 'Area',
  gender: 'Gender',
  economicStatus: 'Economic status',
  parentEducation: 'Parent education',
  distanceFromSchool: 'Distance from school (km)',
  previousFailures: 'Previous failures',
  hasScholarship: 'Scholarship',
  riskScore: 'Risk score',
  riskLevel: 'Risk level',
};

function displayValue(value) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value ?? '—';
}

function importCounts({ created, updated, unchanged }) {
  return `${created} created, ${updated} updated, ${unchanged} unchanged`;
}

export function StudentImportDialog({ onClose }) {
  const queryClient = useQueryClient();
  const preview = useMutation({
    mutationFn: async (file) => {
      const csv = await file.text();
      return { csv, result: await importStudents(csv, true) };
    },
  });
  const apply = useMutation({
    mutationFn: (csv) => importStudents(csv, false),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: studentKeys.all });
      queryClient.invalidateQueries({ queryKey: followUpKeys.all });
      toast({ title: 'Students imported', message: importCounts(result), tone: 'success' });
      onClose();
    },
  });

  const pending = preview.isPending || apply.isPending;
  const error = apply.error ?? preview.error;
  const { errors, errorCount } = error?.details ?? {};
  const result = preview.data?.result;

  return (
    <Modal open onClose={onClose} title="Import students from CSV">
      <label className={styles.file}>
        Student roster
        <input type="file" accept=".csv" disabled={pending} onClick={(event) => { event.currentTarget.value = ''; }} onChange={(event) => {
          const file = event.target.files[0];
          apply.reset();
          if (file) preview.mutate(file);
          else preview.reset();
        }} />
      </label>
      <FormError error={error} />
      {errors?.length > 0 && (
        <div className={styles.results}>
          <table>
            <thead><tr><th>Line</th><th>Field</th><th>Message</th></tr></thead>
            <tbody>
              {errors.map(({ row, field, message }, index) => (
                <tr key={index}><td>{row}</td><td>{field}</td><td>{message}</td></tr>
              ))}
            </tbody>
          </table>
          {errorCount > errors.length && <p>and {errorCount - errors.length} more</p>}
        </div>
      )}
      {result && !error && (
        <>
          <p role="status">{importCounts(result)}</p>
          {result.preview.length > 0 && (
            <div className={styles.results}>
              <ul>
                {result.preview.map(({ id, name, changes }, index) => (
                  <li key={index}>
                    <strong>{name} ({id})</strong>
                    <ul>
                      {Object.entries(changes).map(([field, { from, to }]) => (
                        <li key={field}>{fieldLabels[field]} · {displayValue(from)} → {displayValue(to)}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              {result.created + result.updated > result.preview.length && <p>Showing the first 50 changes.</p>}
            </div>
          )}
        </>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button disabled={!result || Boolean(error) || pending} onClick={() => apply.mutate(preview.data.csv)}>
          {apply.isPending ? 'Importing…' : preview.isPending ? 'Checking…' : 'Import'}
        </Button>
      </div>
    </Modal>
  );
}
