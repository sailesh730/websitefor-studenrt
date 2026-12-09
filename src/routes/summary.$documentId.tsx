import { createFileRoute } from '@tanstack/react-router';
import { SummaryPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/summary/$documentId')({
  head: () => pageHead('Summaries', 'Create concise, detailed, and exam-oriented study summaries.'),
  component: SummaryRoute,
});

function SummaryRoute() {
  const { documentId } = Route.useParams();
  return <SummaryPage routeDocumentId={documentId} />;
}
