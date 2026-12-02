const DATE_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

// Accepts ISO strings from the API; falls back to the raw value for records
// saved before dates were stored as real Date objects.
export function formatDate(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value ?? '') : DATE_FORMAT.format(parsed);
}
