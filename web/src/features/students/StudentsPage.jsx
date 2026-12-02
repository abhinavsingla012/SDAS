import { useEffect } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { studentListQuery } from '../../api/students.js';
import { counselorsQuery } from '../../api/users.js';
import { useAuth } from '../../auth/AuthContext.js';
import { Button } from '../../design/components/Button.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { cx } from '../../design/cx.js';
import { StudentFilters } from './StudentFilters.jsx';
import { StudentTable } from './StudentTable.jsx';
import { useStudentFilters } from './useStudentFilters.js';
import styles from './StudentsPage.module.css';

const PAGE_SIZE = 20;

export function StudentsPage() {
  const { user } = useAuth();
  const filterState = useStudentFilters();
  const { filters, update, hasFilters } = filterState;
  const isAdmin = user.role === 'admin';
  const counselors = useQuery({ ...counselorsQuery(), enabled: isAdmin });

  const { data, error, isPending, isPlaceholderData } = useQuery({
    ...studentListQuery({
      search: filters.q,
      riskLevel: filters.risk,
      area: filters.area,
      economicStatus: filters.income,
      assignedCounselorId: isAdmin ? filters.counselor : undefined,
      sort: filters.sort,
      page: filters.page,
      limit: PAGE_SIZE,
    }),
    placeholderData: keepPreviousData,
  });

  const meta = data?.meta;
  const lastPage = meta?.totalPages;
  const pageOutOfRange = Boolean(meta) && !isPlaceholderData && meta.page > lastPage;

  useEffect(() => {
    if (pageOutOfRange) update({ page: lastPage > 1 ? lastPage : '' }, { replace: true });
  }, [pageOutOfRange, lastPage, update]);

  return (
    <>
      <PageHeader
        title="Students"
        description={isAdmin ? 'Every student in the system.' : 'Students assigned to you.'}
      />
      <StudentFilters {...filterState} counselors={isAdmin ? (counselors.data ?? []) : null} />

      {isPending && <Spinner label="Loading students" />}
      {error && (
        <EmptyState tone="error" title="Couldn’t load students">
          {error.message}
        </EmptyState>
      )}
      {data && data.data.length === 0 && (
        <EmptyState title={hasFilters ? 'No students match these filters' : 'No students yet'}>
          {hasFilters && 'Try removing a filter or searching for a different name.'}
        </EmptyState>
      )}
      {data && data.data.length > 0 && (
        <div className={cx(styles.results, isPlaceholderData && styles.stale)} aria-busy={isPlaceholderData}>
          <p className={styles.count}>
            {meta.total} {meta.total === 1 ? 'student' : 'students'}
          </p>
          <StudentTable students={data.data} />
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
      )}
    </>
  );
}
