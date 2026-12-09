import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { LayoutDashboard, Files, MessageSquare, NotebookPen, ListChecks, Layers, CalendarDays, ChartNoAxesCombined, Settings, Menu, X, LogIn, LogOut, AlertTriangle, WifiOff, Sparkles } from 'lucide-react';
import { Brand } from './brand';
import { useStudy } from './context';
import { API_BASE_URL, apiRequest } from '../../lib/study-api';
import { useQueryClient } from '@tanstack/react-query';
const nav = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard }, { to: '/documents', label: 'My documents', icon: Files },
  { to: '/chat/$documentId', label: 'AI chat', icon: MessageSquare, params: { documentId: 'sample-biology' } },
  { to: '/summary/$documentId', label: 'Summaries', icon: NotebookPen, params: { documentId: 'sample-biology' } },
  { to: '/quiz', label: 'Quizzes', icon: ListChecks }, { to: '/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/planner', label: 'Study planner', icon: CalendarDays }, { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined }, { to: '/settings', label: 'Settings', icon: Settings },
] as const;
export function AppShell({ title, subtitle, children, actions }: { title: string; subtitle?: string; children: ReactNode; actions?: ReactNode }) {
  const { demo, token, setDemo, setToken, setRefreshToken } = useStudy(); const [open, setOpen] = useState(false); const [logoutError, setLogoutError] = useState(''); const [logoutPending, setLogoutPending] = useState(false); const navigate = useNavigate(); const queryClient = useQueryClient();
  async function logout() {
    if (!token || logoutPending) return;
    setLogoutPending(true);
    setLogoutError('');
    try {
      const refreshToken = localStorage.getItem('studymind-refresh-token');
      await apiRequest('/auth/logout', {
        method: 'POST',
        ...(refreshToken ? { body: JSON.stringify({ refresh_token: refreshToken }) } : {}),
      }, token);
      setToken(null);
      setRefreshToken(null);
      setDemo(false);
      queryClient.clear();
      await navigate({ to: '/login' });
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Unable to sign out. Please try again.');
    } finally {
      setLogoutPending(false);
    }
  }
  return <div className="app-layout">
    <aside className={`app-sidebar ${open ? 'open' : ''}`}><div className="sidebar-head"><Brand light /><button className="icon-button sidebar-close" aria-label="Close menu" onClick={() => setOpen(false)}><X /></button></div>
      <nav aria-label="Workspace navigation">{nav.map((item) => <Link key={item.label} to={item.to} {...('params' in item ? { params: item.params } : {})} onClick={() => setOpen(false)} className="side-link" activeProps={{ className: 'side-link active' }}><item.icon size={18} />{item.label}</Link>)}</nav>
      <div className="sidebar-card"><Sparkles size={18} /><strong>{demo ? 'Exploring demo mode' : 'Your study space'}</strong><p>{demo ? 'Everything here uses clearly labeled sample data.' : 'Live features use your connected study service.'}</p>{demo && <button onClick={() => { setDemo(false); void navigate({ to: '/' }); }}>Exit demo</button>}</div>
    </aside>
    {open && <button className="sidebar-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <div className="app-main"><header className="app-topbar"><button className="icon-button mobile-sidebar" aria-label="Open menu" onClick={() => setOpen(true)}><Menu /></button><div className="min-w-0"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div><div className="topbar-actions">{actions}{token && <button className="button secondary small" disabled={logoutPending} onClick={() => void logout()}><LogOut size={15} />{logoutPending ? 'Signing out…' : 'Sign out'}</button>}</div></header>
      {logoutError && <div className="form-error" role="alert">{logoutError}</div>}
      {demo && <div className="demo-banner"><Sparkles size={16} /> <strong>Demo mode</strong> Sample data only. No information is saved and AI is not being called.</div>}
      {!demo && !token && <div className="state-panel"><LogIn size={30} /><h2>Sign in to continue</h2><p>Your study workspace is ready when you are.</p><div className="state-actions"><Link to="/login" className="button primary">Log in</Link><button className="button secondary" onClick={() => setDemo(true)}>Explore the demo</button></div></div>}
      {(demo || token) && <main className="app-content">{children}</main>}
    </div></div>;
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  return <div className="state-panel error-state" role="alert">{API_BASE_URL ? <AlertTriangle size={30} /> : <WifiOff size={30} />}<h2>{API_BASE_URL ? 'We couldn’t load this' : 'Study service not connected'}</h2><p>{msg}</p>{onRetry && <button className="button secondary" onClick={onRetry}>Try again</button>}</div>;
}
export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) { return <div className="state-panel">{icon}<h2>{title}</h2><p>{text}</p>{action}</div>; }
export function LoadingCards() { return <div className="stat-grid" aria-label="Loading">{[1, 2, 3, 4].map((i) => <div key={i} className="stat-card skeleton-card" />)}</div>; }
