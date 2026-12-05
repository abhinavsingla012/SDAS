import { Button } from '../../design/components/Button.jsx';
import { cx } from '../../design/cx.js';
import { SearchInput } from './SearchInput.jsx';
import { ENROLLMENT_LABELS } from './enrollmentStatuses.js';
import styles from './StudentFilters.module.css';

const RISK_OPTIONS = [
  ['', 'All'],
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
];

const SELECTS = [
  { key: 'status', label: 'Status', options: [...Object.entries(ENROLLMENT_LABELS), ['all', 'All']] },
  { key: 'area', label: 'Area', options: [['', 'Any'], ['rural', 'Rural'], ['semi-urban', 'Semi-urban'], ['urban', 'Urban']] },
  { key: 'income', label: 'Income', options: [['', 'Any'], ['low', 'Low'], ['mid', 'Middle'], ['high', 'High']] },
];

const SORT = {
  key: 'sort',
  label: 'Sort',
  options: [['-riskScore', 'Highest risk'], ['attendance', 'Lowest attendance'], ['gpa', 'Lowest GPA'], ['name', 'Name (A–Z)']],
};

function Facet({ label, value, options, onChange }) {
  return (
    <label className={styles.facet}>
      <span className={styles.facetLabel}>{label}</span>
      <select className={styles.select} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function StudentFilters({ filters, update, clear, hasFilters, counselors }) {
  const selects = counselors
    ? [
        ...SELECTS,
        {
          key: 'counselor',
          label: 'Counselor',
          options: [['', 'Any'], ['none', 'Unassigned'], ...counselors.map((c) => [String(c.id), c.name])],
        },
      ]
    : SELECTS;

  return (
    <div className={styles.filters}>
      <SearchInput
        label="Search by name"
        hideLabel
        placeholder="Search by name"
        value={filters.q}
        onSearch={(q) => update({ q })}
        className={styles.search}
      />
      <div className={styles.segments} role="group" aria-label="Risk level">
        <span className={styles.facetLabel} aria-hidden="true">
          Risk
        </span>
        {RISK_OPTIONS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={cx(styles.segment, filters.risk === value && styles.on)}
            aria-pressed={filters.risk === value}
            onClick={() => update({ risk: value })}
          >
            {label}
          </button>
        ))}
      </div>
      {selects.map(({ key, label, options }) => (
        <Facet key={key} label={label} value={filters[key]} options={options} onChange={(value) => update({ [key]: value })} />
      ))}
      <Facet label={SORT.label} value={filters.sort} options={SORT.options} onChange={(value) => update({ sort: value })} />
      {hasFilters && (
        <Button variant="ghost" onClick={clear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
