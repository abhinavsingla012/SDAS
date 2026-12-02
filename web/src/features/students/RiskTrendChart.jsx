import { CategoryScale, Chart, Filler, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { cssVar, useTheme } from '../../design/theme.js';
import { formatShortDate } from '../../lib/formatDate.js';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export function RiskTrendChart({ history }) {
  // Canvas colours come from CSS variables, so redraw when the theme changes.
  useTheme();
  const accent = cssVar('--color-accent');
  const grid = cssVar('--color-border');
  const text = cssVar('--color-text-subtle');

  const data = {
    labels: history.map((point) => formatShortDate(point.recordedAt)),
    datasets: [
      {
        data: history.map((point) => point.riskScore),
        borderColor: accent,
        backgroundColor: cssVar('--color-accent-soft'),
        pointBackgroundColor: accent,
        fill: true,
        tension: 0.3,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      tooltip: { callbacks: { label: (item) => `Risk score: ${item.parsed.y}` } },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: text } },
      y: { min: 0, max: 100, grid: { color: grid }, ticks: { color: text, stepSize: 25 } },
    },
  };

  return (
    <div style={{ height: 240 }}>
      <Line data={data} options={options} aria-label="Risk score over time" role="img" />
    </div>
  );
}
