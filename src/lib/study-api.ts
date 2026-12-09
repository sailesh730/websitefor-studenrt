import { queryOptions } from '@tanstack/react-query';

export const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] ?? '').replace(/\/$/, '');
const ACCESS_TOKEN_KEY = 'studymind-access-token';
const REFRESH_TOKEN_KEY = 'studymind-refresh-token';

export class ApiError extends Error {
  constructor(message: string, public status = 0) {
    super(message);
    this.name = 'ApiError';
  }
}

function publishSession(accessToken: string | null, refreshToken?: string | null) {
  if (typeof window === 'undefined') return;
  if (accessToken) window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  else window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  if (refreshToken !== undefined) {
    if (refreshToken) window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    else window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
  window.dispatchEvent(new CustomEvent('studymind:session', { detail: accessToken }));
}

async function request(path: string, options: RequestInit, token?: string): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    return await fetch(`${API_BASE_URL}/api/v1${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Unable to reach your study service. Check your connection and try again.');
  }
}

async function responseError(response: Response): Promise<ApiError> {
  if (response.status === 401) {
    return new ApiError('Your session has expired. Please sign in again.', 401);
  }
  let detail = '';
  try {
    const body = await response.json() as { detail?: unknown };
    if (typeof body.detail === 'string') detail = body.detail;
    else if (Array.isArray(body.detail) && body.detail[0] && typeof body.detail[0].msg === 'string') {
      detail = body.detail[0].msg;
    }
  } catch {
    // Keep the generic message when the server does not return JSON.
  }
  return new ApiError(
    detail || (response.status === 504
      ? 'The study service is taking longer than expected. Please try again later.'
      : 'The study service could not complete your request. Please try again.'),
    response.status,
  );
}

async function refreshSession(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!response.ok) {
      publishSession(null, null);
      return null;
    }
    const tokens = await response.json() as { access_token: string; refresh_token: string };
    publishSession(tokens.access_token, tokens.refresh_token);
    return tokens.access_token;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError('Your study service is not connected yet. Live features will be available when the FastAPI backend is configured.');
  }
  let accessToken = token;
  if (!accessToken && typeof window !== 'undefined') {
    accessToken = window.localStorage.getItem(ACCESS_TOKEN_KEY) ?? undefined;
  }
  let response = await request(path, options, accessToken);
  if (response.status === 401 && accessToken && path !== '/auth/refresh' && path !== '/auth/login') {
    const refreshed = await refreshSession();
    if (refreshed) {
      accessToken = refreshed;
      if (path === '/auth/logout' && typeof window !== 'undefined') {
        const latestRefreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
        if (latestRefreshToken) {
          options = { ...options, body: JSON.stringify({ refresh_token: latestRefreshToken }) };
        }
      }
      response = await request(path, options, accessToken);
    } else {
      publishSession(null, null);
    }
  }
  if (!response.ok) throw await responseError(response);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function validateStudyFile(file: Pick<File, 'name' | 'size'>): string | null {
  if (!/\.(pdf|docx|txt)$/i.test(file.name)) return 'Choose a PDF, DOCX, or TXT file.';
  if (file.size === 0) return 'This file is empty. Choose a file with study content.';
  if (file.size > 20 * 1024 * 1024) return 'Choose a file smaller than 20 MB.';
  return null;
}

export interface StudyDocument {
  id: string;
  name: string;
  type: string;
  pages: number;
  uploaded_at: string;
  status: 'Uploading' | 'Processing' | 'Ready' | 'Failed';
  processing_error?: string | null;
}

export interface DashboardData {
  total_documents: number;
  study_sessions: number;
  quizzes_completed: number;
  average_score: number;
  streak: number;
  weekly_activity: { day: string; sessions: number }[];
  recent_documents: StudyDocument[];
  recent_activity: { title: string; time: string }[];
}

export interface StudyTask {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  completed: boolean;
  created_at: string;
}

export interface Flashcard {
  id: string;
  document_id: string;
  question: string;
  answer: string;
  difficulty: string;
  review_count: number;
  last_reviewed_at: string | null;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  question_type: 'mcq' | 'true_false';
  options: string[];
}

export interface Quiz {
  id: string;
  document_id: string;
  title: string;
  difficulty: string;
  created_at: string;
  questions: QuizQuestion[];
}

export const dashboardQuery = (token?: string) => queryOptions({
  queryKey: ['dashboard', token],
  queryFn: () => apiRequest<DashboardData>('/dashboard', {}, token),
  retry: false,
});

export const documentsQuery = (token?: string) => queryOptions({
  queryKey: ['documents', token],
  queryFn: () => apiRequest<StudyDocument[]>('/documents', {}, token),
  retry: false,
});
