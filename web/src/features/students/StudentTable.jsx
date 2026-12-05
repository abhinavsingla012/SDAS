import { Link, useLocation } from 'react-router';
import { Sparkline } from '../../design/charts/Sparkline.jsx';
import { Table } from '../../design/components/Table.jsx';
import { cx } from '../../design/cx.js';
import { AREA_LABELS } from '../../lib/cohortLabels.js';
import { rulePoints } from '../../lib/riskScore.js';
import styles from './StudentsPage.module.css';

function RuleCell({ points, children }) {
  return (
    <td
      className={cx(styles.number, styles.figure, points > 0 && styles.tinted)}
      style={points > 0 ? { '--tint': points } : undefined}
      title={points > 0 ? `Adds ${points} points to the risk score` : undefined}
    >
      {children}
    </td>
  );
}

function Change({ value }) {
  if (value === null || value === undefined) return <span className={styles.flat}>—</span>;
  if (value === 0) return <span className={styles.flat}>0</span>;
  return <span className={value > 0 ? styles.up : styles.flat}>{value > 0 ? `+${value}` : `−${Math.abs(value)}`}</span>;
}

const isPlainClick = (event) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export function StudentTable({ students, counselorName, selectedId, onSelect, checkedIds, checkedCount, selectionDisabled, onToggleStudent, onTogglePage }) {
  const { search } = useLocation();

  return (
    <Table>
      <thead>
        <tr>
          <th scope="col" className={styles.checkbox}>
            <input
              type="checkbox"
              aria-label="Select all on this page"
              checked={checkedCount === students.length}
              disabled={selectionDisabled}
              ref={(input) => {
                if (input) input.indeterminate = checkedCount > 0 && checkedCount < students.length;
              }}
              onChange={(event) => onTogglePage(event.target.checked)}
            />
          </th>
          <th scope="col">Student</th>
          <th scope="col" className={styles.number}>
            Att.
          </th>
          <th scope="col" className={styles.number}>
            GPA
          </th>
          {counselorName && (
            <th scope="col" className={styles.wide}>
              Counselor
            </th>
          )}
          <th scope="col" className={styles.wide}>
            Last 6 months
          </th>
          <th scope="col" className={styles.number}>
            Risk score
          </th>
          <th scope="col" className={cx(styles.number, styles.wide)}>
            <abbr title="Change in risk score over the last 6 months">Δ</abbr>
          </th>
        </tr>
      </thead>
      <tbody>
        {students.map((student) => {
          const selected = student.id === selectedId;
          return (
            <tr key={student.id} className={cx(selected && styles.selected)}>
              <td className={styles.checkbox}>
                <input
                  type="checkbox"
                  aria-label={`Select ${student.name}`}
                  checked={checkedIds.has(student.id)}
                  disabled={selectionDisabled}
                  onChange={(event) => onToggleStudent(student.id, event.target.checked)}
                />
              </td>
              <td>
                <Link
                  to={`/students/${student.id}`}
                  state={{ listSearch: search }}
                  className={styles.name}
                  aria-current={selected || undefined}
                  onClick={(event) => {
                    if (!onSelect || !isPlainClick(event)) return;
                    event.preventDefault();
                    onSelect(student.id);
                  }}
                >
                  {student.name}
                </Link>
                <span className={styles.meta}>
                  Grade {student.grade} · {AREA_LABELS[student.area] ?? student.area}
                </span>
              </td>
              <RuleCell points={rulePoints(student, 'attendance')}>{student.attendance}%</RuleCell>
              <RuleCell points={rulePoints(student, 'academics')}>{student.gpa.toFixed(1)}</RuleCell>
              {counselorName && (
                <td className={styles.wide}>
                  {student.assignedCounselorId ? counselorName(student.assignedCounselorId) : <span className={styles.unassigned}>Unassigned</span>}
                </td>
              )}
              <td className={styles.wide}>
                <Sparkline values={student.trend?.points ?? []} level={student.riskLevel} />
              </td>
              <td className={styles.number}>
                <span className={styles.score} style={{ '--score': `${student.riskScore}%` }}>
                  <span className={cx(styles.scoreValue, 'num')}>{student.riskScore}</span>
                  <span className="visually-hidden">, {student.riskLevel} risk</span>
                  <span className={cx(styles.scoreBar, styles[student.riskLevel])} aria-hidden="true" />
                </span>
              </td>
              <td className={cx(styles.number, styles.figure, styles.wide)}>
                <Change value={student.trend?.change} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
