import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, MailCheck, Sparkles } from 'lucide-react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { Brand } from './brand';
import { DemoLink } from './marketing';
import { useStudy } from './context';
import { apiRequest, API_BASE_URL } from '../../lib/study-api';
export function AuthForm({ kind }: { kind: 'login' | 'signup' | 'forgot' | 'reset' }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [name, setName] = useState('');
  const [error, setError] = useState(''); const [pending, setPending] = useState(false); const [verification, setVerification] = useState(false);
  const { setToken, setRefreshToken, setDemo } = useStudy(); const navigate = useNavigate();
  const title = kind === 'login' ? 'Welcome back.' : kind === 'signup' ? 'Your next chapter starts here.' : kind === 'forgot' ? 'Forgot your password?' : 'Set a new password';
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';

  async function submitGoogleCredential(credential?: string) {
    if (!credential || pending) {
      if (!credential) setError('Google did not return a sign-in credential. Please try again.');
      return;
    }
    setError('');
    setPending(true);
    try {
      const result = await apiRequest<{ access_token: string; refresh_token: string }>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential }),
      });
      if (!result.access_token || !result.refresh_token) throw new Error('The sign-in service did not return a session. Please try again.');
      await apiRequest('/auth/me', {}, result.access_token);
      setToken(result.access_token);
      setRefreshToken(result.refresh_token);
      setDemo(false);
      await navigate({ to: '/dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
    } finally {
      setPending(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault(); if (pending) return; setError('');
    if (kind === 'forgot' || kind === 'reset') { setError('Password recovery will be available when your backend provides its recovery endpoints. No email has been sent and no password has been changed.'); return; }
    setPending(true);
    try {
      if (kind === 'signup') {
        await apiRequest('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, display_name: name }) });
        setVerification(true);
      } else {
        const result = await apiRequest<{ access_token: string; refresh_token: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        if (!result.access_token || !result.refresh_token) throw new Error('The sign-in service did not return a session. Please try again.');
        await apiRequest('/auth/me', {}, result.access_token);
        setToken(result.access_token); setRefreshToken(result.refresh_token); setDemo(false); await navigate({ to: '/dashboard' });
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to complete your request.'); } finally { setPending(false); }
  }
  return <div className="auth-layout"><aside className="auth-story"><Brand light /><div><Sparkles size={33} /><h2>Less overwhelm.<br />More <span>“I understand.”</span></h2><p>Meet the study partner that helps you turn a mountain of notes into your next lightbulb moment.</p></div><small>Learn smarter. Understand faster. Remember longer.</small></aside><main className="auth-form-side"><div className="auth-form">{verification ? <><MailCheck size={42} className="text-primary" /><h1>Check your email</h1><p>Your registration request was accepted. Follow any confirmation instructions from your study service, then sign in. You are not signed in yet.</p><Link to="/login" className="button primary">Back to log in</Link></> : <><h1>{title}</h1><p>{kind === 'login' ? 'A little curiosity. A whole lot of possibility.' : kind === 'signup' ? 'Create your account and make learning your own.' : 'We’ll help you find your way back to learning.'}</p>{!API_BASE_URL && <div className="notice">Study service not connected. Live accounts will be available after the Replit backend is deployed. You can still explore the demo.</div>}<form onSubmit={submit}>{kind === 'signup' && <label>Display name<input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" maxLength={80} /></label>}{kind !== 'reset' && <label>Email address<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>}{kind !== 'forgot' && <label>{kind === 'reset' ? 'New password' : 'Password'}<input type="password" required minLength={kind === 'login' ? 1 : 8} autoComplete={kind === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={kind === 'login' ? 'Enter your password' : 'At least 8 characters'} /></label>}{kind === 'login' && <Link to="/forgot-password" className="forgot-link">Forgot password?</Link>}{error && <div className="form-error" role="alert">{error}</div>}<button disabled={pending} className="button primary" type="submit">{pending ? 'Please wait…' : kind === 'login' ? 'Log in' : kind === 'signup' ? 'Create account' : kind === 'forgot' ? 'Request password reset' : 'Update password'}<ArrowRight size={16} /></button></form>{(kind === 'login' || kind === 'signup') && <div className="google-login"><span>or continue with</span>{googleClientId && API_BASE_URL ? <GoogleOAuthProvider clientId={googleClientId}><GoogleLogin onSuccess={response => { void submitGoogleCredential(response.credential); }} onError={() => setError('Google sign-in was not completed. Please try again.')} text={kind === 'signup' ? 'signup_with' : 'signin_with'} theme="outline" shape="rectangular" /></GoogleOAuthProvider> : <p className="google-login-note">Google sign-in is unavailable until both OAuth client ID and backend URL are configured.</p>}</div>}{kind === 'signup' && <p className="auth-foot">By creating an account, you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy policy</Link>.</p>}<p className="auth-foot">{kind === 'login' ? <>New to StudyMind? <Link to="/signup">Create an account</Link></> : <>Already have an account? <Link to="/login">Log in</Link></>}</p><DemoLink className="button secondary" /><Link to="/" className="back-link"><ArrowLeft size={13} />Back to home</Link></>}</div></main></div>;
}
