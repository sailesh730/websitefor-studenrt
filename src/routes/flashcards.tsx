import { createFileRoute } from '@tanstack/react-router';
import { FlashcardsPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/flashcards')({
  head: () => pageHead('Flashcards', 'Review and track flashcards from your study materials.'),
  component: FlashcardsPage,
});
