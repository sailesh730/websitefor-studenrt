import { createFileRoute } from '@tanstack/react-router';
import { PlannerPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/planner')({
  head: () => pageHead('Study planner', 'Create and track your study tasks.'),
  component: PlannerPage,
});
