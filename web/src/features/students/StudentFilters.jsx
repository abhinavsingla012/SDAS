import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { SearchInput } from './SearchInput.jsx';
import styles from './StudentsPage.module.css';

const SELECTS = [
  {
    key: 'risk',
    label: 'Risk level',
    options: [['', 'All risk levels'], ['high', 'High risk'], ['medium', 'Medium risk'], ['low', 'Low risk']],
  },
  {
    key: 'area',
    label: 'Area',
    options: [['', 'All areas'], ['rural', 'Rural'], ['semi-urban', 'Semi-urban'], ['urban', 'Urban']],
  },
  {
    key: 'income',
    label: 'Income group',
    options: [['', 'All income groups'], ['low', 'Low income'], ['mid', 'Middle income'], ['high', 'High income']],
  },
  {
    key: 'sort',
    label: 'Sort by',
    options: [['-riskScore', 'Highest risk first'], ['attendance', 'Lowest attendance'], ['gpa', 'Lowest GPA'], ['name', 'Name (A–Z)']],
  },
];

export function StudentFilters({ filters, update, clear, hasFilters, counselors }) {
  const selects = counselors
    ? [
        ...SELECTS.slice(0, -1),
        {
          key: 'counselor',
          label: 'Counselor',
          options: [['', 'All counselors'], ['none', 'Unassigned'], ...counselors.map((c) => [String(c.id), c.name])],
        },
        SELECTS.at(-1),
      ]
    : SELECTS;

  return (
    <div className={styles.filters}>
      <SearchInput
        label="Search by name"
        placeholder="Search by name"
        value={filters.q}
        onSearch={(q) => update({ q })}
        className={styles.search}
      />
      {selects.map(({ key, label, options }) => (
        <Field key={key} as="select" label={label} value={filters[key]} onChange={(event) => update({ [key]: event.target.value })}>
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </Field>
      ))}
      {hasFilters && (
        <Button variant="ghost" onClick={clear} className={styles.clear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
