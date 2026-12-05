import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { followUpKeys, followUpQueueQuery, updateFollowUp } from '../../api/followUps.js';
import { interventionKeys } from '../../api/interventions.js';
import { Badge } from '../../design/components/Badge.jsx';
import { Button } from '../../design/components/Button.jsx';
import { Card } from '../../design/components/Card.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { formatDate } from '../../lib/formatDate.js';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import { followUpDateBounds, localDate } from '../../lib/localDate.js';
import styles from './DashboardPage.module.css';

const sections = [
  ['overdue', 'Overdue', 'No overdue follow-ups.'],
  ['dueToday', 'Due today', 'No follow-ups due today.'],
  ['upcoming', 'Next 7 days', 'No follow-ups scheduled for the next 7 days.'],
  ['noRecentContact', 'High risk, no contact in 30 days', 'No students meet these criteria.'],
];
const calendarFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

function FollowUpActions({ item, overdue }) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: updateFollowUp,
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: followUpKeys.all }),
      client.invalidateQueries({ queryKey: interventionKeys.all }),
    ]),
  });

  function reschedule(event) {
    event.preventDefault();
    const followUpDate = new FormData(event.currentTarget).get('followUpDate');
    mutation.mutate({ id: item.interventionId, followUpDate });
  }

  return (
    <>
      <div className={styles.queueActions}>
        <Button variant="secondary" disabled={mutation.isPending}
          onClick={() => mutation.mutate({ id: item.interventionId, done: true })}>
          Done
        </Button>
        {overdue && (
          <form className={styles.queueActions} onSubmit={reschedule}>
            <Field type="date" name="followUpDate" label="New follow-up date" hideLabel {...followUpDateBounds()} required />
            <Button variant="secondary" type="submit" disabled={mutation.isPending}>Reschedule</Button>
          </form>
        )}
      </div>
      <FormError error={mutation.error} />
    </>
  );
}

export function FollowUpQueue() {
  const today = localDate();
  const queue = useQuery(followUpQueueQuery(today));
  return (
    <section aria-labelledby="follow-ups-title" className={styles.queue}>
      <h2 id="follow-ups-title">Follow-ups</h2>
      {queue.isPending && <Spinner label="Loading follow-ups" />}
      {queue.error && <EmptyState tone="error" title="Couldn’t load follow-ups">{queue.error.message}</EmptyState>}
      {queue.data && (
        <div className={styles.grid}>
          {sections.map(([key, title, empty]) => {
            const items = queue.data[key];
            const total = queue.data.totals[key];
            return (
              <Card key={key}>
                <header className={styles.cardHeader}>
                  <h3>{title}</h3>
                  <Badge>{items.length < total ? `${items.length} of ${total}` : total}</Badge>
                </header>
                {!items.length && <p className={styles.muted}>{empty}</p>}
                <ul className={styles.list}>
                  {items.map((item) => (
                    <li className={styles.queueRow} key={item.interventionId ?? item.studentId}>
                      <div className={styles.queueStudent}>
                        <div>
                          <Link className={styles.name} to={`/students/${item.studentId}`}>{item.studentName}</Link>
                          <span className={styles.meta}>
                            {item.interventionId
                              ? `${INTERVENTION_TYPE_LABELS[item.type]} · ${calendarFormat.format(new Date(item.followUpDate))}`
                              : item.lastInterventionDate ? `Last contact ${formatDate(item.lastInterventionDate)}` : 'No interventions logged'}
                          </span>
                        </div>
                        <Badge tone={item.riskLevel ?? 'high'}>Score {item.riskScore}</Badge>
                      </div>
                      {item.interventionId && <FollowUpActions item={item} overdue={key === 'overdue'} />}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
