import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Alert } from '../components/States';
import { fieldErrors } from '../utils/format';

const DEMO = [
  { label: 'Admin', email: 'admin@opspilot.dev', password: 'Admin@1234' },
  { label: 'Engineer', email: 'priya@opspilot.dev', password: 'Engineer@123' },
];

function validate(form, mode) {
  const e = {};
  if (mode === 'register' && form.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Enter a valid email address';
  if (mode === 'register' && form.password.length < 8) e.password = 'Password must be at least 8 characters';
  if (mode === 'login' && !form.password) e.password = 'Password is required';
  return e;
}

export default function AuthPage({ mode = 'login' }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from?.pathname || '/'} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const v = validate(form, mode);
    setErrors(v);
    setServerError('');
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      if (mode === 'login') await login({ email: form.email, password: form.password });
      else await register(form);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setServerError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isLogin = mode === 'login';
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 to-indigo-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2 text-white">
          <img src="/favicon.svg" alt="" className="h-9 w-9" />
          <span className="text-2xl font-semibold">OpsPilot</span>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
          <div>
            <h1 className="text-lg font-semibold">{isLogin ? 'Sign in' : 'Create an account'}</h1>
            <p className="text-sm text-slate-500">
              {isLogin ? 'Track and resolve incidents with your team.' : 'New accounts join as engineers.'}
            </p>
          </div>
          {serverError && <Alert>{serverError}</Alert>}
          {!isLogin && (
            <div>
              <label className="label" htmlFor="name">Name</label>
              <input id="name" className="input" value={form.name} onChange={set('name')} autoComplete="name" />
              {errors.name && <p className="field-error">{errors.name}</p>}
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={form.email} onChange={set('email')} autoComplete="email" />
            {errors.email && <p className="field-error">{errors.email}</p>}
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              value={form.password}
              onChange={set('password')}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
            />
            {errors.password && <p className="field-error">{errors.password}</p>}
          </div>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
          </button>
          <p className="text-center text-sm text-slate-500">
            {isLogin ? (
              <>No account? <Link className="text-indigo-600 hover:underline" to="/register">Register</Link></>
            ) : (
              <>Already registered? <Link className="text-indigo-600 hover:underline" to="/login">Sign in</Link></>
            )}
          </p>
        </form>
        {isLogin && (
          <div className="mt-4 rounded-xl bg-white/10 p-4 text-sm text-indigo-100">
            <p className="mb-2 font-medium text-white">Demo accounts</p>
            <div className="flex gap-2">
              {DEMO.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  className="btn flex-1 bg-white/15 text-white hover:bg-white/25"
                  onClick={() => setForm({ ...form, email: d.email, password: d.password })}
                >
                  Use {d.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
