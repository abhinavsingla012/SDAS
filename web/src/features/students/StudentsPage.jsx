import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { exportStudents, studentListQuery } from '../../api/students.js';
import { counselorsQuery } from '../../api/users.js';
import { useAuth } from '../../auth/AuthContext.js';
import { Button } from '../../design/components/Button.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { cx } from '../../design/cx.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';
import { BulkActionDialog } from './BulkActionDialog.jsx';
import { StudentImportDialog } from './StudentImportDialog.jsx';
import { SavedViews } from './SavedViews.jsx';
import { StudentFilters } from './StudentFilters.jsx';
import { StudentRecordPanel } from './StudentRecordPanel.jsx';
import { StudentsSummary } from './StudentsSummary.jsx';
import { StudentTable } from './StudentTable.jsx';
import { useStudentFilters } from './useStudentFilters.js';
import styles from './StudentsPage.module.css';

const PAGE_SIZE = 20;
const PANEL_QUERY = '(min-width: 1200px)';

export function StudentsPage() {
  const { user } = useAuth();
  const filterState = useStudentFilters();
  const { filters, update, hasFilters } = filterState;
  const isAdmin = user.role === 'admin';
  const counselors = useQuery({ ...counselorsQuery(), enabled: isAdmin });
  const showPanel = useMediaQuery(PANEL_QUERY);
  const [selectedId, setSelectedId] = useState(null);
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [action, setAction] = useState(null);
  const [status, setStatus] = useState('');
  const rosterKey = JSON.stringify(filters);
  const [previousRosterKey, setPreviousRosterKey] = useState(rosterKey);
  if (rosterKey !== previousRosterKey) {
    setPreviousRosterKey(rosterKey);
    setCheckedIds(new Set());
    setAction(null);
    setStatus('');
  }

  const rosterParams = {
    search: filters.q,
    riskLevel: filters.risk,
    area: filters.area,
    economicStatus: filters.income,
    assignedCounselorId: isAdmin ? filters.counselor : undefined,
    status: filters.status,
    sort: filters.sort,
  };
  const exportMutation = useMutation({ mutationFn: exportStudents });

  const { data, error, isPending, isPlaceholderData } = useQuery({
    ...studentListQuery({ ...rosterParams, page: filters.page, limit: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const meta = data?.meta;
  const lastPage = meta?.totalPages;
  const pageOutOfRange = Boolean(meta) && !isPlaceholderData && meta.page > lastPage;

  useEffect(() => {
    if (pageOutOfRange) update({ page: lastPage > 1 ? lastPage : '' }, { replace: true });
  }, [pageOutOfRange, lastPage, update]);

  const counselorName = (id) => {
    if (!id) return 'Unassigned';
    if (!isAdmin) return user.name;
    return counselors.data?.find((c) => c.id === id)?.name ?? `Counselor #${id}`;
  };

  const students = data?.data ?? [];
  const checkedOnPage = students.filter(({ id }) => checkedIds.has(id)).map(({ id }) => id);

  function toggleStudent(id, checked) {
    setCheckedIds((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const selected = showPanel ? (students.find((s) => s.id === selectedId) ?? students[0]) : null;
  const first = meta ? (meta.page - 1) * meta.limit + 1 : 0;

  return (
    <div className={cx(selected && styles.withPanel)}>
      <div className={styles.main}>
        <StudentsSummary isAdmin={isAdmin} />
        <div className={styles.toolbar}>
          <StudentFilters {...filterState} counselors={isAdmin ? (counselors.data ?? []) : null} />
          <div className={styles.toolbarActions}>
            <SavedViews user={user} filters={filters} update={update} />
            <Button
              variant="secondary"
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate(rosterParams)}
            >
              {exportMutation.isPending ? 'Exporting…' : 'Export CSV'}
            </Button>
            {isAdmin && <Button variant="secondary" onClick={() => setImportOpen(true)}>Import CSV</Button>}
          </div>
        </div>

        <FormError error={exportMutation.error} />
        {isPending && <Spinner label="Loading students" />}
        {error && (
          <EmptyState tone="error" title="Couldn’t load students">
            {error.message}
          </EmptyState>
        )}
        {data && students.length === 0 && (
          <EmptyState title={hasFilters ? 'No students match these filters' : 'No students yet'}>
            {hasFilters && 'Try removing a filter or searching for a different name.'}
          </EmptyState>
        )}
        <div role="status">{status}</div>
        {students.length > 0 && (
          <div className={cx(styles.results, isPlaceholderData && styles.stale)} aria-busy={isPlaceholderData}>
            {checkedOnPage.length > 0 && (
              <div className={styles.bulkActions}>
                <span>{checkedOnPage.length} selected</span>
                {isAdmin && <Button variant="secondary" disabled={!counselors.isSuccess} onClick={() => setAction('assign')}>Assign counselor…</Button>}
                <Button variant="secondary" onClick={() => setAction('log')}>Log intervention…</Button>
                <Button variant="secondary" onClick={() => setCheckedIds(new Set())}>Clear selection</Button>
              </div>
            )}
            <StudentTable
              checkedIds={checkedIds}
              checkedCount={checkedOnPage.length}
              selectionDisabled={isPlaceholderData}
              onToggleStudent={toggleStudent}
              onTogglePage={(checked) => setCheckedIds(new Set(checked ? students.map(({ id }) => id) : []))}
              students={students}
              counselorName={isAdmin ? counselorName : null}
              selectedId={selected?.id}
              onSelect={showPanel ? setSelectedId : null}
            />
            <div className={styles.footer}>
              <p>
                Showing {first}–{first + students.length - 1} of {meta.total} · tinted cells add points to the risk score
              </p>
              {meta.totalPages > 1 && (
                <nav className={styles.pagination} aria-label="Pagination">
                  <Button variant="secondary" disabled={!meta.hasPreviousPage} onClick={() => update({ page: meta.page - 1 })}>
                    Previous
                  </Button>
                  <span>
                    Page {meta.page} of {meta.totalPages}
                  </span>
                  <Button variant="secondary" disabled={!meta.hasNextPage} onClick={() => update({ page: meta.page + 1 })}>
                    Next
                  </Button>
                </nav>
              )}
            </div>
          </div>
        )}
      </div>
      {isAdmin && importOpen && <StudentImportDialog onClose={() => setImportOpen(false)} />}
      {action && (
        <BulkActionDialog
          action={action}
          studentIds={checkedOnPage}
          counselors={counselors.data ?? []}
          onClose={() => setAction(null)}
          onSuccess={(message) => {
            setCheckedIds(new Set());
            setAction(null);
            setStatus(message);
          }}
        />
      )}
      {selected && (
        <div className={styles.panel}>
          <StudentRecordPanel key={selected.id} student={selected} counselorName={counselorName(selected.assignedCounselorId)} />
        </div>
      )}
    </div>
  );
}
