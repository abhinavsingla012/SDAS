import styles from './RiskLevers.module.css';

const FIXED_FACTORS = {
  economic: 'family income',
  commute: 'the commute',
  history: 'past failures',
  parentEducation: 'parent education',
};

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

export function leverRows({ attendance, gpa, scholarship }) {
  return [
    ...attendance.map((step) => ({ ...step, key: `attendance-${step.target}`, label: `Attendance ${step.target}%` })),
    ...gpa.map((step) => ({ ...step, key: `gpa-${step.target}`, label: `GPA ${step.target.toFixed(1)}` })),
    ...(scholarship?.change < 0 ? [{ ...scholarship, key: 'scholarship', label: 'Scholarship awarded' }] : []),
  ];
}

export function RiskLevers({ student }) {
  const { riskScore, riskLevers, scoreBreakdown } = student;
  const rows = leverRows(riskLevers);
  const { allLevers } = riskLevers;
  const fixed = scoreBreakdown.filter(({ key, points }) => FIXED_FACTORS[key] && points > 0).map(({ key }) => FIXED_FACTORS[key]);

  if (!rows.length) {
    return (
      <p className={styles.note}>
        {riskScore === 0
          ? 'No risk points to reduce.'
          : `Attendance, GPA and scholarship add no points. The score comes from ${listFormat.format(fixed)}.`}
      </p>
    );
  }

  return (
    <>
      <ul className={styles.list}>
        {rows.map((row) => (
          <li key={row.key} className={styles.row}>
            <span className={styles.label}>
              {row.label} <small>{row.riskLevel}</small>
            </span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.bar} style={{ width: `${row.riskScore}%` }} />
              <span className={styles.relief} style={{ left: `${row.riskScore}%`, width: `${-row.change}%` }} />
            </span>
            <b className={styles.score}>
              <span className="visually-hidden">New score </span>
              {row.riskScore}
            </b>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        {rows.length > 1 && `With all of these, the score would be ${allLevers.riskScore} (${allLevers.riskLevel}). `}
        {allLevers.riskScore > 0 && fixed.length > 0
          && `The rest comes from ${listFormat.format(fixed)}, which the school can’t change directly.`}
      </p>
    </>
  );
}
