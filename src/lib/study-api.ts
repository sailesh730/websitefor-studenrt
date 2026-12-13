import { queryOptions } from '@tanstack/react-query';

export const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] ?? '').replace(/\/$/, '');
export class ApiError extends Error {
  constructor(message: string, public status: number = 0) { super(message); }
}
export async function apiRequest<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  if (!API_BASE_URL) throw new ApiError('Your study service is not connected yet. Live features will be available when the FastAPI backend is configured.');
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response: Response;
  try { response = await fetch(`${API_BASE_URL}/api/v1${path}`, { ...options, headers }); }
  catch { throw new ApiError('Unable to reach your study service. Check your connection and try again.'); }
  if (!response.ok) {
    if (response.status === 401) throw new ApiError('Your session has expired. Please sign in again.', 401);
    throw new ApiError(response.status === 504 ? 'The study service is taking longer than expected. Please try again later.' : 'The study service could not complete your request. Please try again.', response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
export function validateStudyFile(file: Pick<File, 'name' | 'size'>): string | null {
  if (!/\.(pdf|docx|txt)$/i.test(file.name)) return 'Choose a PDF, DOCX, or TXT file.';
  if (file.size === 0) return 'This file is empty. Choose a file with study content.';
  return null;
}
export interface StudyDocument { id: string; name: string; type: string; pages: number; uploaded_at: string; status: 'Uploading' | 'Processing' | 'Ready' | 'Failed' }
export interface QuizQuestion { id: string; prompt: string; question_type: 'mcq' | 'true_false'; options: string[] }
export interface Quiz { id: string; document_id: string; title: string; difficulty: string; questions: QuizQuestion[]; created_at: string }
export interface Flashcard { id: string; document_id: string; question: string; answer: string; difficulty: string; review_count: number; last_reviewed_at: string | null; created_at: string }
export interface StudyTask { id: string; title: string; description: string | null; due_date: string | null; completed: boolean; created_at: string }
export interface DashboardData { total_documents: number; study_sessions: number; quizzes_completed: number; average_score: number; streak: number; weekly_activity: { day: string; actions: number }[]; upcoming_tasks: { id: string; title: string; due_date: string }[]; recent_documents: StudyDocument[]; recent_activity: { title: string; time: string }[] }
export const dashboardQuery = (token?: string) => queryOptions({ queryKey: ['dashboard', token], queryFn: () => apiRequest<DashboardData>('/dashboard', {}, token), retry: false });
export const documentsQuery = (token?: string) => queryOptions({ queryKey: ['documents', token], queryFn: () => apiRequest<StudyDocument[]>('/documents', {}, token), retry: false });
