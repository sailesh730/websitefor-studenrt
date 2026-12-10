import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/study-api';
import { useStudy } from './context';
export function useLiveData<T>(key: string, path: string, sample: T) {
  const { demo, token } = useStudy();
  const q = useQuery({ queryKey: [key, token], queryFn: () => apiRequest<T>(path, {}, token ?? undefined), enabled: !demo && !!token, retry: false });
  return { demo, data: demo ? sample : q.data, error: demo ? null : q.error, loading: !demo && q.isLoading, retry: () => void q.refetch() };
}
