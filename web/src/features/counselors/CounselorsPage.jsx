import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { studentListQuery } from '../../api/students.js';
import { counselorsQuery } from '../../api/users.js';
import { Button } from '../../design/components/Button.jsx';
import { Card } from '../../design/components/Card.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { AddCounselorDialog } from './AddCounselorDialog.jsx';
import { AssignmentPlanDialog } from './AssignmentPlanDialog.jsx';
import { QuickAssign } from './QuickAssign.jsx';
import styles from './CounselorsPage.module.css';

export function CounselorsPage() {
  const [adding, setAdding] = useState(false);
  const [planning, setPlanning] = useState(false);
  const counselors = useQuery(counselorsQuery());
  const unassigned = useQuery(studentListQuery({ assignedCounselorId: 'none', sort: '-riskScore', limit: 100 }));

  const unassignedTotal = unassigned.data?.meta.total;

  return (
    <>
      <PageHeader
        title="Counselors"
        description={
          unassignedTotal > 0 ? (
            <>
              <Link to="/students?counselor=none">
                {unassignedTotal} {unassignedTotal === 1 ? 'student has' : 'students have'} no counselor
              </Link>
              . The quick-assign lists start with the highest risk.
            </>
          ) : (
            'Every student has a counselor.'
          )
        }
        actions={
          <>
            {unassignedTotal > 0 && counselors.data?.length > 0 && (
              <Button variant="secondary" onClick={() => setPlanning(true)}>Suggest assignments</Button>
            )}
            <Button onClick={() => setAdding(true)}>Add counselor</Button>
          </>
        }
      />

      {counselors.isPending && <Spinner label="Loading counselors" />}
      {counselors.error && (
        <EmptyState tone="error" title="Couldn’t load counselors">
          {counselors.error.message}
        </EmptyState>
      )}
      {counselors.data?.length === 0 && <EmptyState title="No counselors yet">Add one to start assigning students.</EmptyState>}

      <div className={styles.grid}>
        {counselors.data?.map((counselor) => (
          <Card key={counselor.id} as="article" className={styles.card}>
            <header>
              <h2 className={styles.name}>{counselor.name}</h2>
              <p className={styles.email}>{counselor.email}</p>
            </header>
            <dl className={styles.stats}>
              <div>
                <dt>Students</dt>
                <dd>{counselor.assignedCount}</dd>
              </div>
              <div>
                <dt>High risk</dt>
                <dd className={counselor.highRiskCount ? styles.high : undefined}>{counselor.highRiskCount}</dd>
              </div>
            </dl>
            {counselor.assignedCount > 0 && (
              <Link to={`/students?counselor=${counselor.id}`} className={styles.roster}>
                View roster →
              </Link>
            )}
            <QuickAssign counselor={counselor} unassigned={unassigned.data?.data ?? []} />
          </Card>
        ))}
      </div>

      <AddCounselorDialog open={adding} onClose={() => setAdding(false)} />
      {planning && <AssignmentPlanDialog onClose={() => setPlanning(false)} />}
    </>
  );
}
