export const AREA_LABELS = { rural: 'Rural', 'semi-urban': 'Semi-urban', urban: 'Urban' };
export const INCOME_LABELS = { low: 'Low income', mid: 'Middle income', high: 'High income' };
export const RISK_LEVEL_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };

export const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
