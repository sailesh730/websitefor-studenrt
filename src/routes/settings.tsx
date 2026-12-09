import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/settings')({
  head: () => pageHead('Settings', 'Manage your StudyMind account and profile.'),
  component: SettingsPage,
});
