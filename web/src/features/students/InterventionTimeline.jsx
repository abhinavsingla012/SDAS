import { InterventionOutcome } from '../interventions/InterventionOutcome.jsx';
import { Badge } from '../../design/components/Badge.jsx';
import { formatDate } from '../../lib/formatDate.js';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import styles from './StudentDetailPage.module.css';

export function InterventionTimeline({ interventions }) {
  return (
    <ol className={styles.timeline}>
      {interventions.map((item) => (
        <li key={item.id} className={styles.timelineItem}>
          <div className={styles.timelineHeader}>
            <Badge>{INTERVENTION_TYPE_LABELS[item.type] ?? item.type}</Badge>
            <time dateTime={item.date}>{formatDate(item.date)}</time>
          </div>
          <p className={styles.note}>{item.note}</p>
          {item.createdByName && <p className={styles.meta}>Logged by {item.createdByName}</p>}
          <InterventionOutcome item={item} />
        </li>
      ))}
    </ol>
  );
}
