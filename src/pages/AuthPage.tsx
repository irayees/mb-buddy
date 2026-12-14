import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Moon, Sun } from 'lucide-react';
import {
  mapAuthErrorMessage,
  registerWithEmail,
  resetPasswordWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../services/authService';
import { getScoutProfile, saveScoutProfile } from '../services/profileService';
import { useTheme } from '../hooks/useTheme';

export function AuthPage() {
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'signin' | 'register' | 'reset'>('signin');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  const switchMode = (nextMode: 'signin' | 'register' | 'reset') => {
    setMode(nextMode);
    setError(null);
    setResetSentTo(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        const sentEmail = await resetPasswordWithEmail(email);
        setResetSentTo(sentEmail);
      } catch (err) {
        setError(mapAuthErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      if (!firstName.trim() || !lastName.trim()) {
        setError('Please enter your first and last name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        const cred = await registerWithEmail({ firstName, lastName, email, password });
        await saveScoutProfile(
          cred.user.uid,
          {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim(),
            troopNumber: '',
            onboardingCompleted: false,
          },
          true
        );
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const cred = await signInWithGoogle();
      const existing = await getScoutProfile(cred.user.uid);
      if (!existing) {
        const parts = (cred.user.displayName ?? '').split(' ');
        await saveScoutProfile(
          cred.user.uid,
          {
            firstName: parts[0] ?? '',
            lastName: parts.slice(1).join(' '),
            email: cred.user.email ?? '',
            troopNumber: '',
            onboardingCompleted: false,
          },
          true
        );
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-10">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
      >
        {isDark ? (
          <>
            <Sun className="h-4 w-4 text-amber-400" />
            <span>Light</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-slate-500" />
            <span>Dark</span>
          </>
        )}
      </button>

      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Merit Badge Buddy
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'signin'
              ? 'Sign in to continue working on your merit badges.'
              : mode === 'register'
              ? 'Create your Scout workbook account.'
              : 'Enter your account email and we will send you a password reset link.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        {mode === 'reset' && resetSentTo ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
              <p>
                Password reset link sent to <span className="font-semibold">{resetSentTo}</span>.
                Check your inbox and spam folder.
              </p>
            </div>
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Sign In</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate={mode === 'reset'}>
            {mode === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  First name
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Last name
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                  />
                </label>
              </div>
            )}

            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
              />
            </label>

            {mode !== 'reset' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password-input"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password-input"
                  type="password"
                  required
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                />
              </div>
            )}

            {mode === 'register' && (
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Confirm password
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {submitting
                ? 'Please wait…'
                : mode === 'signin'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : 'Send Reset Link'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Sign In</span>
              </button>
            )}
          </form>
        )}

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogle}
              className="w-full rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Continue with Google
            </button>

            <div className="text-center text-sm text-slate-600 dark:text-slate-400">
              {mode === 'signin' ? (
                <>
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Create Account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Sign In
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
