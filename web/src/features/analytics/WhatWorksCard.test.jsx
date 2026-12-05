import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { analyticsInterventionsQuery } from '../../api/analytics.js';
import { WhatWorksCard } from './WhatWorksCard.jsx';

test('What works shows focusable rating splits, measured risk change and a table', () => {
  const client = new QueryClient();
  const filters = { area: 'urban' };
  client.setQueryData(analyticsInterventionsQuery(filters).queryKey, [
    { type: 'counselling', logged: 4, rated: 3, improved: 2, noChange: 1, worse: 0, measured: 2, avgRiskChange: -4.2 },
    { type: 'mentorship', logged: 0, rated: 0, improved: 0, noChange: 0, worse: 0, measured: 0, avgRiskChange: null },
  ]);
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}><WhatWorksCard filters={filters} /></QueryClientProvider>,
  );

  expect(html).toContain('tabindex="0"');
  expect(html).toContain('4 logged · 3 rated, 2 improved, 1 no change, 0 worse');
  expect(html).toContain('flex-grow:2');
  expect(html).toContain('−4.2 pts, n = 2');
  expect(html).toContain('Not enough data');
  expect(html).toContain('<summary>Show as table</summary>');
  expect(html).toContain('<table>');
});
