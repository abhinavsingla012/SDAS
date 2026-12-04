import { RISK_BANDS } from '../../lib/riskScore.js';
import styles from './RiskScale.module.css';

export function RiskScale({ score }) {
  return (
    <div className={styles.scale} role="img" aria-label={`Score ${score} on a 0 to 100 scale; medium from ${RISK_BANDS.medium}, high from ${RISK_BANDS.high}`}>
      <div className={styles.track} style={{ '--medium': `${RISK_BANDS.medium}%`, '--high': `${RISK_BANDS.high}%` }} />
      <div className={styles.marker} style={{ left: `${score}%` }} />
      <span className={styles.tick} style={{ left: `${RISK_BANDS.medium}%` }}>
        {RISK_BANDS.medium}
      </span>
      <span className={styles.tick} style={{ left: `${RISK_BANDS.high}%` }}>
        {RISK_BANDS.high}
      </span>
    </div>
  );
}
