import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, Truck, BadgeCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="container auth">
      <div className="auth-art">
        <img src="/logo.png" alt="NovaHomes" />
        <h2>Find homes with NovaHomes</h2>
        <ul>
          <li><ShieldCheck size={18} /> Moderated listings from owners & agencies</li>
          <li><Truck size={18} /> Inquire and schedule viewings</li>
          <li><BadgeCheck size={18} /> Save favourites across devices</li>
        </ul>
      </div>
      <div className="auth-card card">
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

function useRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  return () => navigate(location.state?.from || '/', { replace: true });
}

export function Login() {
  const { login } = useAuth();
  const redirect = useRedirect();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(form.email, form.password);
      redirect();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue to your account.">
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Email</span>
          <input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </label>
        <p className="auth-switch" style={{ marginTop: 0 }}>
          <Link to="/forgot-password">Forgot password?</Link>
        </p>
        {error && <div className="alert">{error}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="auth-switch">
        New to NovaHomes? <Link to="/register" state={location.state}>Create an account</Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMsg('');
    try {
      const { api } = await import('../lib/api');
      const d = await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setMsg(d.message || 'Check your email for a reset link.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Forgot password" subtitle="We’ll email you a reset link if the account exists.">
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {error && <div className="alert">{error}</div>}
        {msg && <div className="alert success">{msg}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={loading}>{loading ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
    </AuthShell>
  );
}

export function ResetPassword() {
  const navigate = useNavigate();
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { api, tokenStore } = await import('../lib/api');
      const d = await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      if (d.token) tokenStore.set(d.token);
      navigate('/account', { replace: true });
      window.location.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Enter a new password for your account.">
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>New password</span>
          <input type="password" required minLength={4} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div className="alert">{error}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={loading || !token}>{loading ? 'Saving…' : 'Update password'}</button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmail() {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const token = params.get('token') || '';
  const [msg, setMsg] = useState('Verifying…');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      if (!token) {
        setError('Missing verification token');
        setMsg('');
        return;
      }
      try {
        const { api } = await import('../lib/api');
        const d = await api('/auth/verify-email', { method: 'POST', body: { token } });
        setMsg(d.message || 'Email verified');
      } catch (err) {
        setError(err.message);
        setMsg('');
      }
    })();
  }, [token]);

  return (
    <AuthShell title="Email verification" subtitle="Confirming your address.">
      {error && <div className="alert">{error}</div>}
      {msg && <div className="alert success">{msg}</div>}
      <p className="auth-switch"><Link to="/login">Continue to sign in</Link></p>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const redirect = useRedirect();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(form);
      redirect();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="It takes less than a minute.">
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Full name</span>
          <input required autoComplete="name" value={form.name} onChange={set('name')} />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        </label>
        <label className="field">
          <span>Phone number</span>
          <input type="tel" autoComplete="tel" placeholder="024 000 0000" value={form.phone} onChange={set('phone')} />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" required minLength={4} autoComplete="new-password" value={form.password} onChange={set('password')} />
        </label>
        {error && <div className="alert">{error}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={loading}>{loading ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login" state={location.state}>Sign in</Link>
      </p>
    </AuthShell>
  );
}
