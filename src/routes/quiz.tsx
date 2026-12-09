import { createFileRoute } from '@tanstack/react-router';
import { QuizPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/quiz')({
  head: () => pageHead('Quizzes', 'Practice with quizzes generated from your documents.'),
  component: QuizPage,
});
