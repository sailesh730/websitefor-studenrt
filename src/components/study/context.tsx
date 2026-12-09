import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
interface StudyState {
  demo: boolean;
  setDemo: (value: boolean) => void;
  token: string | null;
  setToken: (value: string | null) => void;
  setRefreshToken: (value: string | null) => void;
}
const StudyContext = createContext<StudyState>({
  demo: false,
  setDemo: () => {},
  token: null,
  setToken: () => {},
  setRefreshToken: () => {},
});
export function StudyProvider({ children }: { children: ReactNode }) {
  const [demo, setDemoState] = useState(false); const [token, setTokenState] = useState<string | null>(null);
  useEffect(() => {
    setDemoState(sessionStorage.getItem('studymind-demo') === '1');
    setTokenState(localStorage.getItem('studymind-access-token'));
    const updateSession = (event: Event) => {
      setTokenState((event as CustomEvent<string | null>).detail);
    };
    window.addEventListener('studymind:session', updateSession);
    return () => window.removeEventListener('studymind:session', updateSession);
  }, []);
  const setDemo = (v: boolean) => { setDemoState(v); if (v) sessionStorage.setItem('studymind-demo', '1'); else sessionStorage.removeItem('studymind-demo'); };
  const setToken = (v: string | null) => {
    setTokenState(v);
    if (v) localStorage.setItem('studymind-access-token', v);
    else localStorage.removeItem('studymind-access-token');
  };
  const setRefreshToken = (v: string | null) => {
    if (v) localStorage.setItem('studymind-refresh-token', v);
    else localStorage.removeItem('studymind-refresh-token');
  };
  return <StudyContext.Provider value={{ demo, setDemo, token, setToken, setRefreshToken }}>{children}</StudyContext.Provider>;
}
export const useStudy = () => useContext(StudyContext);
