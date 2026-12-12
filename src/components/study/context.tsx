import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
interface StudyState { demo: boolean; setDemo: (value: boolean) => void; token: string | null; setToken: (value: string | null) => void; refreshToken: string | null; setRefreshToken: (value: string | null) => void }
const StudyContext = createContext<StudyState>({ demo: false, setDemo: () => {}, token: null, setToken: () => {}, refreshToken: null, setRefreshToken: () => {} });
export function StudyProvider({ children }: { children: ReactNode }) {
  const [demo, setDemoState] = useState(false); const [token, setTokenState] = useState<string | null>(null); const [refreshToken, setRefreshTokenState] = useState<string | null>(null);
  useEffect(() => { setDemoState(sessionStorage.getItem('studymind-demo') === '1'); }, []);
  const setDemo = (v: boolean) => { setDemoState(v); if (v) sessionStorage.setItem('studymind-demo', '1'); else sessionStorage.removeItem('studymind-demo'); };
  const setToken = (v: string | null) => { setTokenState(v); };
  const setRefreshToken = (v: string | null) => { setRefreshTokenState(v); };
  return <StudyContext.Provider value={{ demo, setDemo, token, setToken, refreshToken, setRefreshToken }}>{children}</StudyContext.Provider>;
}
export const useStudy = () => useContext(StudyContext);
