import { createFileRoute } from '@tanstack/react-router';
import { AnalyticsPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/analytics')({
  head: () => pageHead('Analytics', 'Review saved StudyMind learning activity.'),
  component: AnalyticsPage,
});
