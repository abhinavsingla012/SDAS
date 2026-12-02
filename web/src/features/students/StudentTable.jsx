import { Link, useLocation } from 'react-router';
import { RiskBadge } from '../../design/components/Badge.jsx';
import { Table } from '../../design/components/Table.jsx';
import styles from './StudentsPage.module.css';

const AREA_LABELS = { rural: 'Rural', 'semi-urban': 'Semi-urban', urban: 'Urban' };

export function StudentTable({ students }) {
  const { search } = useLocation();

  return (
    <Table>
      <thead>
        <tr>
          <th scope="col">Student</th>
          <th scope="col">Grade</th>
          <th scope="col">Area</th>
          <th scope="col" className={styles.number}>Attendance</th>
          <th scope="col" className={styles.number}>GPA</th>
          <th scope="col">Risk</th>
          <th scope="col" className={styles.number}>Dropout probability</th>
        </tr>
      </thead>
      <tbody>
        {students.map((student) => (
          <tr key={student.id}>
            <td>
              <Link to={`/students/${student.id}`} state={{ listSearch: search }} className={styles.name}>
                {student.name}
              </Link>
            </td>
            <td>{student.grade}</td>
            <td>{AREA_LABELS[student.area] ?? student.area}</td>
            <td className={styles.number}>{student.attendance}%</td>
            <td className={styles.number}>{student.gpa.toFixed(1)}</td>
            <td>
              <span className={styles.risk}>
                <RiskBadge level={student.riskLevel} />
                <span className={styles.score}>{student.riskScore}</span>
              </span>
            </td>
            <td className={styles.number}>{student.dropoutProbability}%</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
