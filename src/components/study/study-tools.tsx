import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, FileText, Layers, ListChecks, LoaderCircle, Plus, Send, Trash2 } from 'lucide-react';
import { AppShell, EmptyState, ErrorState } from './app-shell';
import { useLiveData } from './live-data';
import { useStudy } from './context';
import { sampleDocuments } from '../../lib/study-config';
import { apiRequest, type Flashcard, type Quiz, type StudyDocument, type StudyTask } from '../../lib/study-api';

function useStudyDocuments() {
  return useLiveData<StudyDocument[]>('documents', '/documents', sampleDocuments);
}

function DocumentPicker({
  documents,
  selected,
  onChange,
}: {
  documents: StudyDocument[];
  selected: string;
  onChange: (value: string) => void;
}) {
  return <label className="block text-sm font-medium">Study document
    <select className="mt-2 w-full" value={selected} onChange={event => onChange(event.target.value)}>
      <option value="">Choose a document</option>
      {documents.map(document => <option key={document.id} value={document.id}>{document.name} · {document.status}</option>)}
    </select>
  </label>;
}

function DemoNotice() {
  return <p className="notice" role="status">Demo mode uses sample documents only. Sign in and upload your own document to use live AI tools.</p>;
}

function FeatureFailure({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return <ErrorState error={error} onRetry={onRetry} />;
}

export function ChatPage({ routeDocumentId }: { routeDocumentId: string }) {
  const { demo, token } = useStudy();
  const client = useQueryClient();
  const documents = useStudyDocuments();
  const available = documents.data ?? [];
  const [documentId, setDocumentId] = useState('');
  const [question, setQuestion] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string; citations?: Array<{ page: number | null; document_name: string }> }>>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const previousRouteDocumentId = useRef(routeDocumentId);
  useEffect(() => {
    const routeChanged = previousRouteDocumentId.current !== routeDocumentId;
    previousRouteDocumentId.current = routeDocumentId;
    const shouldSelectRoute = available.some(document => document.id === routeDocumentId);
    if (routeChanged) {
      const next = shouldSelectRoute ? routeDocumentId : available[0]?.id;
      setDocumentId(next ?? '');
    } else if (!documentId && available.length) {
      setDocumentId(shouldSelectRoute ? routeDocumentId : available[0].id);
    }
  }, [available, documentId, routeDocumentId]);
  const history = useQuery({
    queryKey: ['chat-history', token, documentId],
    queryFn: () => apiRequest<{ conversation_id: string | null; messages: typeof messages }>(
      `/documents/${encodeURIComponent(documentId)}/conversations/latest`, {}, token ?? undefined,
    ),
    enabled: !demo && !!token && !!documentId && documentId !== 'sample-biology',
    retry: false,
  });
  useEffect(() => {
    setConversationId(history.data?.conversation_id ?? null);
    setMessages(history.data?.messages ?? []);
  }, [history.data, documentId]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!documentId || !text || pending) return;
    if (demo) {
      setError('Demo mode does not call AI or send sample documents to a service.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const result = await apiRequest<{
        conversation_id: string;
        answer: string;
        citations: Array<{ page: number | null; document_name: string }>;
      }>(`/documents/${encodeURIComponent(documentId)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ question: text, conversation_id: conversationId }),
      }, token ?? undefined);
      setConversationId(result.conversation_id);
      setMessages(previous => [...previous, { role: 'user', content: text }, { role: 'assistant', content: result.answer, citations: result.citations }]);
      setQuestion('');
      await client.invalidateQueries({ queryKey: ['chat-history', token, documentId] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send your question.');
    } finally {
      setPending(false);
    }
  }

  return <AppShell title="AI chat" subtitle="Ask questions grounded in your own study materials.">
    {demo && <DemoNotice />}
    {documents.error && <FeatureFailure error={documents.error} onRetry={documents.retry} />}
    {!documents.error && <div className="panel space-y-5">
      <DocumentPicker documents={available} selected={documentId} onChange={value => { setDocumentId(value); setMessages([]); setConversationId(null); }} />
      {history.error && <FeatureFailure error={history.error} onRetry={() => void history.refetch()} />}
      <div className="max-h-[55vh] min-h-48 space-y-4 overflow-y-auto rounded-xl border p-4" aria-live="polite">
        {!messages.length && <p className="text-sm text-muted-foreground">Ask a question to start a document-grounded conversation.</p>}
        {messages.map((message, index) => <article key={`${index}-${message.role}`} className="rounded-lg bg-muted p-4">
          <strong className="capitalize">{message.role === 'assistant' ? 'StudyMind' : 'You'}</strong>
          <p className="mt-2 whitespace-pre-wrap text-sm">{message.content}</p>
          {message.citations?.length ? <ul className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
            {message.citations.map((citation, citationIndex) => <li key={`${citation.document_name}-${citation.page}-${citationIndex}`} className="rounded border px-2 py-1">
              {citation.document_name}{citation.page ? ` · page ${citation.page}` : ''}
            </li>)}
          </ul> : null}
        </article>)}
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={event => void sendMessage(event)}>
        <textarea className="min-h-12 flex-1" aria-label="Ask a question" value={question} onChange={event => setQuestion(event.target.value)} maxLength={4000} placeholder="Ask about a concept in your document…" />
        <button className="button primary self-end" disabled={pending || !documentId || !question.trim()} type="submit">
          {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />} Ask
        </button>
      </form>
    </div>}
  </AppShell>;
}

export function SummaryPage({ routeDocumentId }: { routeDocumentId: string }) {
  const { demo, token } = useStudy();
  const documents = useStudyDocuments();
  const client = useQueryClient();
  const [documentId, setDocumentId] = useState('');
  const [kind, setKind] = useState('short');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const previousRouteDocumentId = useRef(routeDocumentId);
  const summaries = useQuery({
    queryKey: ['summaries', token, documentId],
    queryFn: () => apiRequest<Array<{ id: string; kind: string; content: string; created_at: string }>>(
      `/documents/${encodeURIComponent(documentId)}/summaries`, {}, token ?? undefined,
    ),
    enabled: !demo && !!token && !!documentId && documentId !== 'sample-biology',
    retry: false,
  });
  useEffect(() => {
    const routeChanged = previousRouteDocumentId.current !== routeDocumentId;
    previousRouteDocumentId.current = routeDocumentId;
    const available = documents.data ?? [];
    const shouldSelectRoute = available.some(document => document.id === routeDocumentId);
    if (routeChanged) {
      const next = shouldSelectRoute ? routeDocumentId : available[0]?.id;
      if (next) setDocumentId(next);
    } else if (available.length && !documentId) {
      setDocumentId(shouldSelectRoute ? routeDocumentId : available[0].id);
    }
  }, [documents.data, documentId, routeDocumentId]);
  async function generate() {
    if (demo || !documentId) return;
    setError(''); setPending(true);
    try {
      await apiRequest(`/documents/${encodeURIComponent(documentId)}/summaries`, {
        method: 'POST', body: JSON.stringify({ kind }),
      }, token ?? undefined);
      await client.invalidateQueries({ queryKey: ['summaries', token, documentId] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to generate a summary.');
    } finally {
      setPending(false);
    }
  }
  return <AppShell title="Summaries" subtitle="Turn a long chapter into a clearer study guide.">
    {demo && <DemoNotice />}
    {documents.error && <FeatureFailure error={documents.error} onRetry={documents.retry} />}
    {!documents.error && <section className="panel space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <DocumentPicker documents={documents.data ?? []} selected={documentId} onChange={setDocumentId} />
        <label className="block text-sm font-medium">Summary style
          <select className="mt-2 w-full" value={kind} onChange={event => setKind(event.target.value)}>
            <option value="short">Short summary</option><option value="detailed">Detailed summary</option>
            <option value="exam">Exam-oriented</option><option value="key_concepts">Key concepts</option>
            <option value="definitions">Definitions</option>
          </select>
        </label>
        <button className="button primary" disabled={demo || !documentId || pending} onClick={() => void generate()}><BookOpen size={16} />{pending ? 'Generating…' : ' Generate'}</button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {summaries.error && <FeatureFailure error={summaries.error} onRetry={() => void summaries.refetch()} />}
      {summaries.isLoading && <p role="status">Loading summaries…</p>}
      {summaries.data?.length ? summaries.data.map(summary => <article className="rounded-xl border p-5" key={summary.id}>
        <div className="panel-heading"><h2 className="capitalize">{summary.kind.replaceAll('_', ' ')}</h2><small>{new Date(summary.created_at).toLocaleString()}</small></div>
        <div className="mt-4 whitespace-pre-wrap text-sm leading-7">{summary.content}</div>
      </article>) : !summaries.isLoading && !summaries.error && !demo && <EmptyState icon={<FileText size={28} />} title="No summaries yet" text="Choose a document and summary style to create your first study guide." />}
    </section>}
  </AppShell>;
}

export function QuizPage() {
  const { demo, token } = useStudy();
  const documents = useStudyDocuments();
  const [documentId, setDocumentId] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [count, setCount] = useState(5);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ score: number; correct: number; total: number; results: Array<{ question_id: string; correct: boolean; correct_answer: string; explanation: string }> } | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function generate() {
    if (demo || !documentId) return;
    setPending(true); setError(''); setQuiz(null); setResult(null); setAnswers({});
    try {
      const response = await apiRequest<Quiz>(`/documents/${encodeURIComponent(documentId)}/quizzes`, {
        method: 'POST',
        body: JSON.stringify({ difficulty, question_count: count, question_types: ['mcq', 'true_false'] }),
      }, token ?? undefined);
      setQuiz(response);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create a quiz.');
    } finally {
      setPending(false);
    }
  }
  async function submit() {
    if (!quiz) return;
    setPending(true); setError('');
    try {
      const response = await apiRequest<typeof result>(`/quizzes/${encodeURIComponent(quiz.id)}/submit`, {
        method: 'POST', body: JSON.stringify({ answers }),
      }, token ?? undefined);
      setResult(response);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit your answers.');
    } finally {
      setPending(false);
    }
  }
  const resultsByQuestion = new Map((result?.results ?? []).map(item => [item.question_id, item]));
  return <AppShell title="Quizzes" subtitle="Practice with questions drawn from your documents.">
    {demo && <DemoNotice />}
    {documents.error && <FeatureFailure error={documents.error} onRetry={documents.retry} />}
    {!documents.error && <div className="space-y-5">
      <section className="panel grid gap-4 sm:grid-cols-[1fr_180px_130px_auto] sm:items-end">
        <DocumentPicker documents={documents.data ?? []} selected={documentId} onChange={setDocumentId} />
        <label className="block text-sm font-medium">Difficulty
          <select className="mt-2 w-full" value={difficulty} onChange={event => setDifficulty(event.target.value)}><option>easy</option><option>medium</option><option>hard</option></select>
        </label>
        <label className="block text-sm font-medium">Questions
          <select className="mt-2 w-full" value={count} onChange={event => setCount(Number(event.target.value))}>{[5, 10, 15, 20].map(value => <option key={value} value={value}>{value}</option>)}</select>
        </label>
        <button className="button primary" disabled={demo || !documentId || pending} onClick={() => void generate()}>{pending ? 'Working…' : 'Generate quiz'}</button>
      </section>
      {error && <div className="form-error" role="alert">{error}</div>}
      {quiz && <section className="panel space-y-5"><div className="panel-heading"><h2>{quiz.title}</h2><span className="status-pill">{quiz.difficulty}</span></div>
        {quiz.questions.map((question, index) => {
          const review = resultsByQuestion.get(question.id);
          return <fieldset className="rounded-xl border p-4" key={question.id} disabled={!!result}>
            <legend className="px-1 text-sm font-semibold">{index + 1}. {question.prompt}</legend>
            <div className="mt-3 grid gap-2">
              {question.options.map(option => <label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm" key={option}>
                <input type="radio" name={question.id} value={option} checked={answers[question.id] === option} onChange={() => setAnswers(value => ({ ...value, [question.id]: option }))} />
                {option}
              </label>)}
            </div>
            {review && <p className={`mt-3 text-sm ${review.correct ? 'text-primary' : 'text-destructive'}`}>{review.correct ? 'Correct.' : `Answer: ${review.correct_answer}.`} {review.explanation}</p>}
          </fieldset>;
        })}
        {result ? <p className="rounded-xl bg-muted p-4 font-semibold" role="status">Score: {result.score}% ({result.correct} / {result.total} correct)</p>
          : <button className="button primary" disabled={pending || Object.keys(answers).length !== quiz.questions.length} onClick={() => void submit()}><Check size={16} /> Submit answers</button>}
      </section>}
    </div>}
  </AppShell>;
}

export function FlashcardsPage() {
  const { demo, token } = useStudy();
  const client = useQueryClient();
  const documents = useStudyDocuments();
  const [documentId, setDocumentId] = useState('');
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState('medium');
  const [revealed, setRevealed] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const cards = useQuery({
    queryKey: ['flashcards', token, documentId],
    queryFn: () => apiRequest<Flashcard[]>(`/flashcards${documentId ? `?document_id=${encodeURIComponent(documentId)}` : ''}`, {}, token ?? undefined),
    enabled: !demo && !!token,
    retry: false,
  });
  async function generate() {
    if (!documentId || demo) return;
    setPending(true); setError('');
    try {
      await apiRequest(`/documents/${encodeURIComponent(documentId)}/flashcards`, {
        method: 'POST', body: JSON.stringify({ count, difficulty }),
      }, token ?? undefined);
      await client.invalidateQueries({ queryKey: ['flashcards', token, documentId] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to generate flashcards.');
    } finally {
      setPending(false);
    }
  }
  async function reveal(card: Flashcard) {
    if (revealed === card.id) { setRevealed(null); return; }
    if (demo) return;
    setError('');
    try {
      await apiRequest(`/flashcards/${encodeURIComponent(card.id)}/review`, { method: 'PATCH' }, token ?? undefined);
      setRevealed(card.id);
      await client.invalidateQueries({ queryKey: ['flashcards', token, documentId] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save this review.');
    }
  }
  return <AppShell title="Flashcards" subtitle="Recall a concept, then reveal the explanation.">
    {demo && <DemoNotice />}
    {documents.error && <FeatureFailure error={documents.error} onRetry={documents.retry} />}
    {!documents.error && <div className="space-y-5">
      <section className="panel grid gap-4 sm:grid-cols-[1fr_150px_150px_auto] sm:items-end">
        <DocumentPicker documents={documents.data ?? []} selected={documentId} onChange={setDocumentId} />
        <label className="block text-sm font-medium">Cards
          <select className="mt-2 w-full" value={count} onChange={event => setCount(Number(event.target.value))}>{[5, 10, 15, 20, 30].map(value => <option key={value}>{value}</option>)}</select>
        </label>
        <label className="block text-sm font-medium">Difficulty
          <select className="mt-2 w-full" value={difficulty} onChange={event => setDifficulty(event.target.value)}><option>easy</option><option>medium</option><option>hard</option></select>
        </label>
        <button className="button primary" disabled={demo || !documentId || pending} onClick={() => void generate()}><Plus size={16} />{pending ? 'Creating…' : 'Generate'}</button>
      </section>
      {error && <div className="form-error" role="alert">{error}</div>}
      {cards.error && <FeatureFailure error={cards.error} onRetry={() => void cards.refetch()} />}
      {cards.isLoading && <p role="status">Loading flashcards…</p>}
      {cards.data?.length ? <div className="document-grid">{cards.data.map(card => <button className="panel document-card text-left" key={card.id} onClick={() => void reveal(card)}>
        <span className="document-icon"><Layers size={22} /></span>
        <span className="status-pill">{card.difficulty}</span>
        <strong className="mt-4 block">{card.question}</strong>
        {revealed === card.id && <span className="mt-4 block whitespace-pre-wrap text-sm text-muted-foreground">{card.answer}</span>}
        <small className="mt-3 block text-muted-foreground">{card.review_count} reviews · Click to {revealed === card.id ? 'hide answer' : 'reveal answer'}</small>
      </button>)}</div> : !cards.isLoading && !cards.error && !demo && <EmptyState icon={<Layers size={30} />} title="No flashcards yet" text="Choose a document and generate a set to start reviewing." />}
    </div>}
  </AppShell>;
}

export function PlannerPage() {
  const { demo, token } = useStudy();
  const client = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const tasks = useQuery({
    queryKey: ['tasks', token],
    queryFn: () => apiRequest<StudyTask[]>('/tasks', {}, token ?? undefined),
    enabled: !demo && !!token,
    retry: false,
  });
  async function createTask(event: FormEvent) {
    event.preventDefault();
    if (demo || !title.trim()) return;
    setError(''); setPending(true);
    try {
      await apiRequest('/tasks', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), description: description.trim() || null, due_date: dueDate || null }),
      }, token ?? undefined);
      setTitle(''); setDescription(''); setDueDate('');
      await client.invalidateQueries({ queryKey: ['tasks', token] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create the study task.');
    } finally {
      setPending(false);
    }
  }
  async function taskAction(path: string, method: 'PATCH' | 'DELETE') {
    setError(''); setPending(true);
    try {
      await apiRequest(path, { method }, token ?? undefined);
      await client.invalidateQueries({ queryKey: ['tasks', token] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update the study task.');
    } finally {
      setPending(false);
    }
  }
  return <AppShell title="Study planner" subtitle="Turn a big goal into a few manageable next steps.">
    {demo && <DemoNotice />}
    <div className="space-y-5">
      <form className="panel grid gap-4 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end" onSubmit={event => void createTask(event)}>
        <label className="block text-sm font-medium">Task<input className="mt-2 w-full" required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} placeholder="Review chapter 4" /></label>
        <label className="block text-sm font-medium">Notes<input className="mt-2 w-full" maxLength={4000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Optional details" /></label>
        <label className="block text-sm font-medium">Due date<input className="mt-2 w-full" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} /></label>
        <button className="button primary" disabled={demo || !title.trim() || pending} type="submit"><Plus size={16} /> {pending ? 'Saving…' : 'Add task'}</button>
      </form>
      {error && <div className="form-error" role="alert">{error}</div>}
      {tasks.error && <FeatureFailure error={tasks.error} onRetry={() => void tasks.refetch()} />}
      {tasks.isLoading && <p role="status">Loading your planner…</p>}
      {tasks.data?.length ? <section className="panel space-y-3">{tasks.data.map(task => <article className="flex flex-wrap items-center gap-3 rounded-lg border p-4" key={task.id}>
        <button className="icon-button" disabled={pending} aria-label={task.completed ? 'Mark task incomplete' : 'Complete task'} onClick={() => void taskAction(`/tasks/${encodeURIComponent(task.id)}/complete`, 'PATCH')}>
          <Check className={task.completed ? 'text-primary' : 'text-muted-foreground'} size={18} />
        </button>
        <div className="min-w-0 flex-1"><strong className={task.completed ? 'line-through opacity-60' : ''}>{task.title}</strong>{task.description && <p className="mt-1 text-sm text-muted-foreground">{task.description}</p>}
          {task.due_date && <small className="mt-1 block text-muted-foreground">Due {new Date(`${task.due_date}T00:00:00`).toLocaleDateString()}</small>}
        </div>
        <button className="icon-button" disabled={pending} aria-label={`Delete ${task.title}`} onClick={() => void taskAction(`/tasks/${encodeURIComponent(task.id)}`, 'DELETE')}><Trash2 size={16} /></button>
      </article>)}</section> : !tasks.isLoading && !tasks.error && !demo && <EmptyState icon={<ListChecks size={30} />} title="A clear page" text="Add a study task to create your first plan." />}
    </div>
  </AppShell>;
}

export function AnalyticsPage() {
  const { demo, token } = useStudy();
  const analytics = useQuery({
    queryKey: ['analytics', token],
    queryFn: () => apiRequest<{ documents: number; study_sessions: number; quizzes_completed: number; average_score: number; flashcards_created: number; flashcards_reviewed: number }>('/analytics', {}, token ?? undefined),
    enabled: !demo && !!token,
    retry: false,
  });
  return <AppShell title="Analytics" subtitle="A factual snapshot of your saved study activity.">
    {demo && <DemoNotice />}
    {analytics.error && <FeatureFailure error={analytics.error} onRetry={() => void analytics.refetch()} />}
    {analytics.isLoading && <p role="status">Loading your analytics…</p>}
    {analytics.data && <div className="stat-grid">
      {[['Documents', analytics.data.documents], ['Study sessions', analytics.data.study_sessions], ['Quizzes completed', analytics.data.quizzes_completed], ['Average quiz score', `${analytics.data.average_score}%`], ['Flashcards created', analytics.data.flashcards_created], ['Flashcard reviews', analytics.data.flashcards_reviewed]].map(([label, value]) => <article className="stat-card" key={label}><p>{label}</p><strong>{value}</strong><small>Based on your saved activity</small></article>)}
    </div>}
  </AppShell>;
}

export function SettingsPage() {
  const { token, setToken, setRefreshToken } = useStudy();
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ['settings', token],
    queryFn: () => apiRequest<{ email: string; display_name: string; created_at: string }>('/settings', {}, token ?? undefined),
    enabled: !!token,
    retry: false,
  });
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (profile.data) setName(profile.data.display_name); }, [profile.data]);
  async function save(event: FormEvent) {
    event.preventDefault();
    setError(''); setMessage('');
    try {
      await apiRequest('/settings', { method: 'PATCH', body: JSON.stringify({ display_name: name }) }, token ?? undefined);
      setMessage('Profile saved.');
      await client.invalidateQueries({ queryKey: ['settings', token] });
      await client.invalidateQueries({ queryKey: ['auth-me', token] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save your profile.');
    }
  }
  async function logout() {
    if (!token) return;
    try {
      const refreshToken = localStorage.getItem('studymind-refresh-token');
      await apiRequest('/auth/logout', {
        method: 'POST',
        ...(refreshToken ? { body: JSON.stringify({ refresh_token: refreshToken }) } : {}),
      }, token);
      setToken(null); setRefreshToken(null); client.clear();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign out.');
    }
  }
  return <AppShell title="Settings" subtitle="Manage your StudyMind account.">
    {profile.error && <FeatureFailure error={profile.error} onRetry={() => void profile.refetch()} />}
    {profile.isLoading && <p role="status">Loading your settings…</p>}
    {profile.data && <div className="max-w-2xl space-y-5">
      <form className="panel space-y-4" onSubmit={event => void save(event)}>
        <div className="panel-heading"><h2>Profile</h2></div>
        <label className="block text-sm font-medium">Display name<input className="mt-2 w-full" maxLength={80} required value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="block text-sm font-medium">Email address<input className="mt-2 w-full" value={profile.data.email} disabled /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        {message && <p className="text-sm text-primary" role="status">{message}</p>}
        <button className="button primary" type="submit">Save changes</button>
      </form>
      <section className="panel space-y-3">
        <h2 className="text-lg font-semibold">Session</h2>
        <p className="text-sm text-muted-foreground">Sign out from this browser. Your saved documents stay in your account.</p>
        <button className="button secondary" onClick={() => void logout()}>Sign out</button>
      </section>
    </div>}
  </AppShell>;
}

