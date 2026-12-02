const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const SHORT_DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export const formatDate = (value) => DATE.format(new Date(value));
export const formatShortDate = (value) => SHORT_DATE.format(new Date(value));
