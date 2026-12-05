import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { InterventionOutcome } from './InterventionOutcome.jsx';

test('shows a select with the stored outcome and a not-rated option', () => {
  const render = (outcome) => renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <InterventionOutcome item={{ id: 2, studentName: 'Student', outcome }} />
    </QueryClientProvider>,
  );

  expect(render('no_change')).toContain('<option value="no_change" selected="">No change</option>');
  expect(render(null)).toContain('<option value="" selected="">Not rated</option>');
});
