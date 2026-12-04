// Maps scores onto an SVG box. The domain is padded around the data, or fixed
// when a chart must line up with absolute bands such as the 35/65 thresholds.
export function plotPoints(values, { width, height, padX = 4, padY = 4, domain }) {
  const [lo, hi] = domain ?? [Math.min(...values) - 6, Math.max(...values) + 6];
  const step = values.length > 1 ? (width - 2 * padX) / (values.length - 1) : 0;
  const y = (value) => height - padY - ((value - lo) / (hi - lo)) * (height - 2 * padY);
  return { points: values.map((value, index) => [padX + index * step, y(value)]), y };
}
