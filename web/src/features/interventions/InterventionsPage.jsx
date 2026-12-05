import { InterventionOutcome } from './InterventionOutcome.jsx';
import { analyticsKey } from '../../api/analytics.js';
import { followUpKeys } from '../../api/followUps.js';
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { deleteIntervention, interventionKeys, interventionListQuery } from '../../api/interventions.js';
import { useAuth } from '../../auth/AuthContext.js';
import { Badge } from '../../design/components/Badge.jsx';
import { Button } from '../../design/components/Button.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Modal } from '../../design/components/Modal.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { Table } from '../../design/components/Table.jsx';
import { cx } from '../../design/cx.js';
import { formatDate } from '../../lib/formatDate.js';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import styles from './InterventionsPage.module.css';

const PAGE_SIZE = 20;

export function InterventionsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [pendingDelete, setPendingDelete] = useState(null);

  const type = searchParams.get('type') ?? '';
  const page = Number(searchParams.get('page')) || 1;
  const setParams = (params) => setSearchParams(Object.fromEntries(Object.entries(params).filter(([, value]) => value)));

  const { data, error, isPending, isPlaceholderData } = useQuery({
    ...interventionListQuery({ type, page, limit: PAGE_SIZE, sort: '-date' }),
    placeholderData: keepPreviousData,
  });

  const lastPage = data?.meta.totalPages;
  const pageOutOfRange = Boolean(data) && !isPlaceholderData && page > lastPage;

  useEffect(() => {
    if (!pageOutOfRange) return;
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (lastPage > 1) next.set('page', lastPage);
        else next.delete('page');
        return next;
      },
      { replace: true }
    );
  }, [pageOutOfRange, lastPage, setSearchParams]);

  const removal = useMutation({
    mutationFn: deleteIntervention,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: interventionKeys.all }),
        queryClient.invalidateQueries({ queryKey: analyticsKey }),
        queryClient.invalidateQueries({ queryKey: followUpKeys.all }),
      ]);
      setPendingDelete(null);
    },
  });

  const canDelete = (item) => user.role === 'admin' || item.createdById === user.id;
  const closeDialog = () => {
    setPendingDelete(null);
    removal.reset();
  };

  return (
    <>
      <PageHeader
        title="Interventions"
        description={user.role === 'admin' ? 'Every intervention logged for any student.' : 'Interventions for students assigned to you.'}
      />

      <div className={styles.filters}>
        <Field as="select" label="Type" value={type} onChange={(event) => setParams({ type: event.target.value })}>
          <option value="">All types</option>
          {Object.entries(INTERVENTION_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Field>
      </div>

      {isPending && <Spinner label="Loading interventions" />}
      {error && (
        <EmptyState tone="error" title="Couldn’t load interventions">
          {error.message}
        </EmptyState>
      )}
      {data?.data.length === 0 && (
        <EmptyState title={type ? 'No interventions of this type' : 'No interventions logged yet'}>
          Interventions are logged from a student’s page.
        </EmptyState>
      )}
      {data?.data.length > 0 && (
        <div className={cx(styles.results, isPlaceholderData && styles.stale)} aria-busy={isPlaceholderData}>
          <p className={styles.count}>
            {data.meta.total} {data.meta.total === 1 ? 'intervention' : 'interventions'}
          </p>
          <Table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Student</th>
                <th scope="col">Type</th>
                <th scope="col">Note</th>
                <th scope="col">Logged by</th>
                <th scope="col">Outcome</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((item) => (
                <tr key={item.id}>
                  <td className={styles.nowrap}>{formatDate(item.date)}</td>
                  <td>
                    <Link to={`/students/${item.studentId}`} className={styles.student}>
                      {item.studentName}
                    </Link>
                  </td>
                  <td>
                    <Badge>{INTERVENTION_TYPE_LABELS[item.type] ?? item.type}</Badge>
                  </td>
                  <td>
                    <p className={styles.note}>{item.note}</p>
                  </td>
                  <td className={styles.nowrap}>{item.createdByName ?? '—'}</td>
                  <td><InterventionOutcome item={item} /></td>
                  <td>
                    {canDelete(item) && (
                      <Button variant="ghost" onClick={() => setPendingDelete(item)} aria-label={`Delete intervention for ${item.studentName}`}>
                        Delete
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          {data.meta.totalPages > 1 && (
            <nav className={styles.pagination} aria-label="Pagination">
              <Button variant="secondary" disabled={!data.meta.hasPreviousPage} onClick={() => setParams({ type, page: page - 1 })}>
                Previous
              </Button>
              <span>
                Page {data.meta.page} of {data.meta.totalPages}
              </span>
              <Button variant="secondary" disabled={!data.meta.hasNextPage} onClick={() => setParams({ type, page: page + 1 })}>
                Next
              </Button>
            </nav>
          )}
        </div>
      )}

      <Modal open={Boolean(pendingDelete)} onClose={closeDialog} title="Delete this intervention?">
        {pendingDelete && (
          <>
            <p className={styles.muted}>
              {INTERVENTION_TYPE_LABELS[pendingDelete.type] ?? pendingDelete.type} for {pendingDelete.studentName} on{' '}
              {formatDate(pendingDelete.date)}. This can’t be undone.
            </p>
            <FormError error={removal.error} />
            <div className={styles.dialogActions}>
              <Button variant="secondary" onClick={closeDialog}>
                Cancel
              </Button>
              <Button onClick={() => removal.mutate(pendingDelete.id)} disabled={removal.isPending}>
                {removal.isPending ? 'Deleting…' : 'Delete'}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
