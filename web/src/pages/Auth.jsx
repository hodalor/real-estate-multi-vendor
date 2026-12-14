import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, Truck, BadgeCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { localGhanaDigits, toE164Ghana } from '../lib/phone';
import {
  confirmFirebasePhoneOtp,
  firebaseEnabled,
  mapFirebaseError,
  sendFirebasePhoneOtp,
  signInWithGoogle,
  teardownFirebasePhone,
} from '../lib/firebase';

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

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.5-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1.1 3.1-4.5 8-11.3 8-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44c11.1 0 20-8.9 20-20 0-1.3-.1-2.3-.4-3.5z" />
    </svg>
  );
}

function AuthDivider() {
  return <p className="auth-divider"><span>or</span></p>;
}

function GoogleButton({ onClick, loading, label = 'Continue with Google' }) {
  if (!firebaseEnabled()) return null;
  return (
    <button type="button" className="btn btn-google btn-lg btn-block" onClick={onClick} disabled={loading}>
      <GoogleMark /> {label}
    </button>
  );
}

export function Login() {
  const { login, loginWithFirebase } = useAuth();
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

  const google = async () => {
    setError('');
    setLoading(true);
    try {
      const g = await signInWithGoogle();
      const result = await loginWithFirebase(g.idToken);
      if (result.needsProfile) {
        sessionStorage.setItem('nh_google_signup', JSON.stringify({ idToken: g.idToken, profile: result.profile || g }));
        window.location.assign('/register?google=1');
        return;
      }
      redirect();
    } catch (err) {
      setError(mapFirebaseError(err) === 'PHONE_FALLBACK' ? err.message : mapFirebaseError(err));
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
      <AuthDivider />
      <GoogleButton onClick={google} loading={loading} label="Sign in with Google" />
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
      const { tokenStore } = await import('../lib/api');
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
  const { register, loginWithFirebase } = useAuth();
  const redirect = useRedirect();
  const location = useLocation();
  const [step, setStep] = useState(1);
  const [channel, setChannel] = useState('phone');
  const [phoneVia, setPhoneVia] = useState(null);
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devCode, setDevCode] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [firebaseIdToken, setFirebaseIdToken] = useState('');
  const [method, setMethod] = useState('phone');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => () => teardownFirebasePhone(), []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('google') !== '1') return;
    try {
      const stored = JSON.parse(sessionStorage.getItem('nh_google_signup') || 'null');
      if (!stored?.idToken) return;
      setMethod('google');
      setFirebaseIdToken(stored.idToken);
      setForm((f) => ({
        ...f,
        name: stored.profile?.name || f.name,
        email: stored.profile?.email || f.email,
        phone: stored.profile?.phone ? localGhanaDigits(stored.profile.phone) : f.phone,
      }));
      setStep(2);
    } catch {
      /* ignore */
    }
  }, []);

  const resetOtpState = () => {
    setOtp('');
    setOtpSent(false);
    setDevCode('');
    setVerificationToken('');
    setFirebaseIdToken('');
    setPhoneVia(null);
    teardownFirebasePhone();
  };

  const switchChannel = () => {
    const next = channel === 'phone' ? 'email' : 'phone';
    setChannel(next);
    setMethod(next);
    setIdentifier('');
    resetOtpState();
    setError('');
    setStep(1);
  };

  const sendCode = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (channel === 'phone') {
        const e164 = toE164Ghana(identifier);
        if (!e164) throw new Error('Enter a valid Ghana mobile number.');
        let via = 'server';
        if (firebaseEnabled()) {
          try {
            await sendFirebasePhoneOtp(e164);
            via = 'firebase';
          } catch (err) {
            const mapped = mapFirebaseError(err);
            if (mapped !== 'PHONE_FALLBACK') throw new Error(mapped);
            const d = await api('/auth/otp/send', { method: 'POST', body: { channel: 'phone', phone: e164 } });
            setDevCode(d.devCode || '');
            via = 'server';
          }
        } else {
          const d = await api('/auth/otp/send', { method: 'POST', body: { channel: 'phone', phone: e164 } });
          setDevCode(d.devCode || '');
        }
        setPhoneVia(via);
        setMethod('phone');
      } else {
        const email = identifier.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
        const d = await api('/auth/otp/send', { method: 'POST', body: { channel: 'email', email } });
        setDevCode(d.devCode || '');
        setMethod('email');
      }
      setOtpSent(true);
      setCooldown(45);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const confirmCode = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (channel === 'phone' && phoneVia === 'firebase') {
        const idToken = await confirmFirebasePhoneOtp(otp);
        const existing = await loginWithFirebase(idToken);
        if (!existing.needsProfile) {
          redirect();
          return;
        }
        setFirebaseIdToken(idToken);
        setForm((f) => ({ ...f, phone: localGhanaDigits(identifier) }));
      } else {
        const body = channel === 'phone'
          ? { channel: 'phone', phone: toE164Ghana(identifier), code: otp }
          : { channel: 'email', email: identifier.trim().toLowerCase(), code: otp };
        const d = await api('/auth/otp/verify', { method: 'POST', body });
        setVerificationToken(d.verificationToken);
        if (channel === 'email') setForm((f) => ({ ...f, email: identifier.trim().toLowerCase() }));
        else setForm((f) => ({ ...f, phone: localGhanaDigits(identifier) }));
      }
      setStep(2);
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setError(mapped === 'PHONE_FALLBACK' ? err.message : mapped);
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    setError('');
    setLoading(true);
    try {
      const g = await signInWithGoogle();
      const result = await loginWithFirebase(g.idToken);
      if (!result.needsProfile) {
        redirect();
        return;
      }
      setMethod('google');
      setFirebaseIdToken(g.idToken);
      setForm((f) => ({
        ...f,
        name: result.profile?.name || g.name || f.name,
        email: result.profile?.email || g.email || f.email,
      }));
      setStep(2);
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setError(mapped === 'PHONE_FALLBACK' ? err.message : mapped);
    } finally {
      setLoading(false);
    }
  };

  const finish = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password && form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await register({
        method,
        name: form.name,
        email: form.email,
        phone: form.phone || identifier,
        password: form.password,
        firebaseIdToken: firebaseIdToken || undefined,
        verificationToken: verificationToken || undefined,
      });
      sessionStorage.removeItem('nh_google_signup');
      redirect();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const subtitle = step === 1
    ? (channel === 'phone'
      ? 'We’ll send a code to your phone first. You add your name and password next.'
      : 'We’ll send a code to your email first. You add your name and password next.')
    : method === 'google'
      ? 'Google verified your email. Finish your profile.'
      : 'Verified. Add the rest of your details.';

  return (
    <AuthShell title="Create your account" subtitle={subtitle}>
      <div className="auth-steps" aria-hidden>
        <span className={`auth-step ${step === 1 ? 'on' : 'done'}`}>1 · Verify</span>
        <span className={`auth-step ${step === 2 ? 'on' : ''}`}>2 · Account</span>
      </div>

      {step === 1 && !otpSent && (
        <form onSubmit={sendCode} className="stack">
          {channel === 'phone' ? (
            <label className="field">
              <span>Phone number</span>
              <div className="phone-split">
                <span className="phone-prefix">+233</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  required
                  placeholder="24 000 0000"
                  value={identifier}
                  onChange={(e) => setIdentifier(localGhanaDigits(e.target.value))}
                />
              </div>
            </label>
          ) : (
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@email.com"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </label>
          )}
          {error && <div className="alert">{error}</div>}
          <button className="btn btn-primary btn-lg btn-block" disabled={loading}>
            {loading ? 'Sending code…' : 'Send verification code'}
          </button>
          <button type="button" className="auth-text-btn" onClick={switchChannel}>
            {channel === 'phone' ? 'Register with email instead' : 'Register with phone instead'}
          </button>
        </form>
      )}

      {step === 1 && otpSent && (
        <form onSubmit={confirmCode} className="stack">
          <p className="muted" style={{ margin: 0 }}>
            Enter the 6-digit code sent to <strong>{channel === 'phone' ? `+233 ${identifier}` : identifier}</strong>
          </p>
          <label className="field">
            <span>Verification code</span>
            <input
              className="otp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
          {devCode && <p className="muted">Dev code: <strong>{devCode}</strong></p>}
          {error && <div className="alert">{error}</div>}
          <button className="btn btn-primary btn-lg btn-block" disabled={loading || otp.length !== 6}>
            {loading ? 'Verifying…' : 'Verify and continue'}
          </button>
          <div className="auth-inline">
            <button type="button" className="auth-text-btn" disabled={loading || cooldown > 0} onClick={() => sendCode()}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
            <button type="button" className="auth-text-btn" onClick={() => { resetOtpState(); setError(''); }}>
              Change {channel === 'phone' ? 'number' : 'email'}
            </button>
          </div>
          <button type="button" className="auth-text-btn" onClick={switchChannel}>
            {channel === 'phone' ? 'Register with email instead' : 'Register with phone instead'}
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={finish} className="stack">
          <label className="field">
            <span>Full name</span>
            <input required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          {method !== 'email' && (
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                readOnly={method === 'google'}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
          )}
          {method !== 'phone' && (
            <label className="field">
              <span>Phone number <em>(optional)</em></span>
              <div className="phone-split">
                <span className="phone-prefix">+233</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="24 000 0000"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: localGhanaDigits(e.target.value) })}
                />
              </div>
            </label>
          )}
          <label className="field">
            <span>{method === 'google' ? 'Password' : 'Password'} {method === 'google' && <em>(optional — for email sign-in later)</em>}</span>
            <input
              type="password"
              required={method !== 'google'}
              minLength={method === 'google' ? undefined : 4}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>
          {(method !== 'google' || form.password) && (
            <label className="field">
              <span>Confirm password</span>
              <input
                type="password"
                required={method !== 'google' || Boolean(form.password)}
                minLength={4}
                autoComplete="new-password"
                value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              />
            </label>
          )}
          {error && <div className="alert">{error}</div>}
          <button className="btn btn-primary btn-lg btn-block" disabled={loading}>
            {loading ? 'Creating account…' : 'Create account'}
          </button>
          <button type="button" className="auth-text-btn" onClick={() => { setStep(1); setError(''); }}>
            Back to verification
          </button>
        </form>
      )}

      {step === 1 && (
        <>
          <AuthDivider />
          <GoogleButton onClick={google} loading={loading} />
        </>
      )}
      <div id="recaptcha-container" />
      <p className="auth-switch">
        Already have an account? <Link to="/login" state={location.state}>Sign in</Link>
      </p>
    </AuthShell>
  );
}
