import { plotPoints } from '../../design/charts/sparkline.js';
import { RISK_BANDS } from '../../lib/riskScore.js';
import styles from './ScoreTrend.module.css';

const WIDTH = 340;
const HEIGHT = 120;
const LEFT = 26;

export function ScoreTrend({ values, level }) {
  if (values.length < 2) return <p className={styles.empty}>Not enough history for a trend yet.</p>;

  const { points, y } = plotPoints(values, { width: WIDTH - LEFT, height: HEIGHT, padX: 12, padY: 18, domain: [0, 100] });
  const shifted = points.map(([x, py]) => [x + LEFT, py]);

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className={styles.chart} role="img" aria-label={`Risk score by month: ${values.join(', ')}`}>
      <rect x={LEFT} y={y(100)} width={WIDTH - LEFT} height={y(RISK_BANDS.high) - y(100)} className={styles.highBand} />
      {[RISK_BANDS.high, RISK_BANDS.medium].map((band) => (
        <g key={band}>
          <line x1={LEFT} x2={WIDTH} y1={y(band)} y2={y(band)} className={styles.bandLine} />
          <text x="0" y={y(band) + 4} className={styles.axis}>
            {band}
          </text>
        </g>
      ))}
      <polyline points={shifted.join(' ')} className={styles.line} />
      {shifted.map(([x, py], index) => {
        const last = index === shifted.length - 1;
        return (
          <g key={index}>
            <circle cx={x} cy={py} r={last ? 4 : 2.5} className={last ? styles[level] : styles.dot} />
            <text x={x} y={py - 8} textAnchor="middle" className={styles.value}>
              {values[index]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
