import { createFileRoute } from '@tanstack/react-router';
import { AppShell } from '../components/study/app-shell';
import { DashboardContent } from '../components/study/dashboard-content';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/dashboard')({ head:()=>pageHead('Overview','Your documents, study activity, and progress at a glance.'), component:()=> <AppShell title="Overview" subtitle="A little progress, every day."><DashboardContent/></AppShell> });
