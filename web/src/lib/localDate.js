export function localDate(value = new Date()) {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

export function followUpDateBounds(now = new Date()) {
  const nextYear = new Date(now);
  nextYear.setFullYear(now.getFullYear() + 1);
  if (nextYear.getMonth() !== now.getMonth()) nextYear.setDate(0);
  return { min: localDate(now), max: localDate(nextYear) };
}
