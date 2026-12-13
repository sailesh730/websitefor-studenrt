import { Link, ClientOnly } from '@tanstack/react-router';
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import {
  ArrowUpRight,
  CalendarClock,
  Clock3,
  Files,
  Flame,
  Layers,
  ListChecks,
  MessageSquare,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { sampleDashboard } from '../../lib/study-config';
import type { DashboardData } from '../../lib/study-api';
import { useLiveData } from './live-data';
import { ErrorState, LoadingCards } from './app-shell';

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function dueDateLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntil = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (daysUntil < 0) return `Overdue · ${Math.abs(daysUntil)}d`;
  if (daysUntil === 0) return 'Due today';
  if (daysUntil === 1) return 'Due tomorrow';
  return `Due in ${daysUntil} days`;
}

export function ActivityChart({ data }: { data: DashboardData['weekly_activity'] }) {
  return (
    <div className="dashboard-chart">
      <ClientOnly fallback={<div className="skeleton-card h-full" />}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 5, left: -25, bottom: 0 }}>
            <defs>
              <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ background: 'var(--background)', borderColor: 'var(--border)', borderRadius: 8, fontSize: 11 }}
              formatter={value => [`${value} actions`, 'Learning activity']}
            />
            <Area type="monotone" dataKey="actions" stroke="var(--primary)" strokeWidth={2.5} fill="url(#activityFill)" />
          </AreaChart>
        </ResponsiveContainer>
      </ClientOnly>
    </div>
  );
}

export function DashboardContent() {
  const { data, demo, error, loading, retry } = useLiveData<DashboardData>('dashboard', '/dashboard', sampleDashboard);
  if (loading) return <LoadingCards />;
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (!data) return null;

  const weeklyActions = data.weekly_activity.reduce((total, day) => total + day.actions, 0);

  return (
    <>
      <div className="dashboard-welcome">
        <div>
          <h2>{demo ? 'Welcome to your smarter study space.' : 'Let’s make today a little smarter.'}</h2>
          <p>One clear next step can turn a busy study week into real progress.</p>
        </div>
        <Sparkles size={48} aria-hidden="true" />
      </div>

      <div className="stat-grid">
        {[
          { icon: Files, label: 'Documents uploaded', value: data.total_documents },
          { icon: Clock3, label: 'Study sessions', value: data.study_sessions },
          { icon: ListChecks, label: 'Quizzes completed', value: data.quizzes_completed },
          { icon: Target, label: 'Average quiz score', value: `${data.average_score}%` },
        ].map(stat => (
          <article className="stat-card" key={stat.label}>
            <stat.icon size={18} aria-hidden="true" />
            <p>{stat.label}</p>
            <strong>{stat.value}</strong>
            <small>{demo ? 'Illustrative sample data' : 'From your study activity'}</small>
          </article>
        ))}
      </div>

      <div className="quick-actions">
        <Link to="/documents"><Upload size={17} />Upload material</Link>
        <Link to="/chat/$documentId" params={{ documentId: demo ? 'sample-biology' : 'select' }}><MessageSquare size={17} />Ask about your notes</Link>
        <Link to="/quiz"><ListChecks size={17} />Practice a quiz</Link>
        <Link to="/flashcards"><Layers size={17} />Review flashcards</Link>
      </div>

      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Learning activity</h2>
              <p>{weeklyActions} learning actions in the last seven days</p>
            </div>
            <span className="text-xs text-muted-foreground">Last 7 days</span>
          </div>
          <ActivityChart data={data.weekly_activity} />
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Recent activity</h2></div>
          {data.recent_activity.length ? data.recent_activity.map((activity, index) => (
            <div className="activity-row" key={`${activity.title}-${activity.time}-${index}`}>
              <span aria-hidden="true" />
              <div><strong>{activity.title}</strong><small>{displayDate(activity.time)}</small></div>
            </div>
          )) : <p className="dashboard-empty">Your learning activity will appear here.</p>}
        </section>
      </div>

      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <h2>Pick up where you left off</h2>
            <Link to="/documents">View all</Link>
          </div>
          {data.recent_documents.map(document => (
            <Link
              className="document-row"
              key={document.id}
              to="/documents/$documentId"
              params={{ documentId: document.id }}
            >
              <span className="document-icon"><Files size={20} /></span>
              <div className="document-info">
                <strong>{document.name}</strong>
                <small>{document.pages} pages · Added {displayDate(document.uploaded_at)}</small>
              </div>
              <span className={`status-pill${document.status === 'Failed' ? ' failed' : ''}`}>{document.status}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ))}
          {!data.recent_documents.length && (
            <p className="dashboard-empty">Upload your first document to start studying with your notes.</p>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Upcoming study tasks</h2>
            <Link to="/planner">Open planner</Link>
          </div>
          {data.upcoming_tasks.length ? data.upcoming_tasks.map(task => (
            <div className="task-preview-row" key={task.id}>
              <CalendarClock size={17} aria-hidden="true" />
              <div><strong>{task.title}</strong><small>{dueDateLabel(task.due_date)}</small></div>
            </div>
          )) : <p className="dashboard-empty">No upcoming tasks. Add one in your planner to keep your study plan on track.</p>}
          <div className="streak-card">
            <Flame size={32} aria-hidden="true" />
            <div><strong>{data.streak} day study streak</strong><p>Show up for yourself, one day at a time.</p></div>
          </div>
        </section>
      </div>
    </>
  );
}
