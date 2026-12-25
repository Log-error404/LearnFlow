import React, { useState } from 'react';
import { api, html, setToken } from '../lib/api.js';
import { Badge, Button, Card } from '../components/ui.js';

export function OnboardingPage({ onAuthSuccess, showToast }) {
  const [mode, setMode] = useState('login'); // login | register | forgot
  const [step, setStep] = useState('auth'); // auth | setup
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetMinutes, setTargetMinutes] = useState(45);
  const [playlistUrl, setPlaylistUrl] = useState('PL-learnflow-ds-algo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [authedUser, setAuthedUser] = useState(null);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setError('');

    if (mode === 'forgot') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const res = await api('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email, new_password: password }),
        });
        setToken(res.access_token);
        showToast('Password updated and signed in', 'success');
        onAuthSuccess(res.user);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { email, full_name: fullName, password }
          : { email, password };
      const res = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      setToken(res.access_token);
      setAuthedUser(res.user);
      if (mode === 'login' && res.user.onboarding_completed) {
        onAuthSuccess(res.user);
      } else if (mode === 'login') {
        onAuthSuccess(res.user);
      } else {
        setStep('setup');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSetupSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const updatedUser = await api('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          target_minutes: Number(targetMinutes) || 45,
          onboarding_completed: true,
        }),
      });
      if (playlistUrl.trim()) {
        await api('/api/courses/import', {
          method: 'POST',
          body: JSON.stringify({ playlist_url: playlistUrl.trim() }),
        });
      }
      showToast('Workspace ready. Welcome to LearnFlow!', 'success');
      onAuthSuccess(updatedUser);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return html`
    <div className="min-h-screen bg-lf-bg flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        <div className="md:col-span-5 flex flex-col justify-between p-2">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-lf-soft border border-lf-border text-xs font-medium text-lf-accent">
              Watch → Practice → Code → Revise
            </div>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-lf-text">LearnFlow</h1>
            <p className="mt-2 text-sm text-lf-muted leading-relaxed">
              Turn YouTube playlists into structured courses with timestamped notes, transcript-grounded AI practice, an isolated coding workspace, and spaced-repetition revision.
            </p>
          </div>
          <div className="mt-8 space-y-3 text-xs text-lf-muted border-t border-lf-border pt-4">
            <div>• Real YouTube Data API import + clearly labeled sample courses</div>
            <div>• Grounded AI questions that never fabricate missing transcripts</div>
            <div>• Isolated Python sandbox for coding challenges</div>
          </div>
        </div>

        <div className="md:col-span-7">
          <${Card} padding="p-6 md:p-8">
            ${step === 'auth'
              ? html`
                  <div className="flex items-center justify-between border-b border-lf-border pb-4 mb-5">
                    <div>
                      <h2 className="text-lg font-semibold text-lf-text">
                        ${mode === 'register'
                          ? 'Create your workspace'
                          : mode === 'forgot'
                          ? 'Reset your password'
                          : 'Sign in to LearnFlow'}
                      </h2>
                      <p className="text-xs text-lf-muted mt-0.5">
                        ${mode === 'forgot'
                          ? 'Enter your registered email and choose a new password.'
                          : 'Your notes, progress, and submissions stay private to your account.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick=${() => {
                        setError('');
                        setMode(mode === 'register' ? 'login' : 'register');
                      }}
                      className="text-xs font-medium text-lf-accent hover:underline"
                    >
                      ${mode === 'register' ? 'Have an account? Sign in' : 'New here? Sign up'}
                    </button>
                  </div>

                  ${error &&
                  html`
                    <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
                      <span>${error}</span>
                      ${mode === 'register' &&
                      error.toLowerCase().includes('already exists') &&
                      html`
                        <button
                          type="button"
                          onClick=${() => {
                            setError('');
                            setMode('login');
                          }}
                          className="underline font-medium shrink-0"
                        >
                          Sign in instead
                        </button>
                      `}
                    </div>
                  `}

                  <form onSubmit=${handleAuthSubmit} className="space-y-4">
                    ${mode === 'register' &&
                    html`
                      <div>
                        <label className="block text-xs font-medium text-lf-text mb-1">Full name</label>
                        <input
                          type="text"
                          required
                          value=${fullName}
                          onChange=${(e) => setFullName(e.target.value)}
                          placeholder="Ada Lovelace"
                          className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                        />
                      </div>
                    `}
                    <div>
                      <label className="block text-xs font-medium text-lf-text mb-1">Email address</label>
                      <input
                        type="email"
                        required
                        value=${email}
                        onChange=${(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-lf-text">
                          ${mode === 'forgot' ? 'New password' : 'Password'}
                        </label>
                        ${mode === 'login' &&
                        html`
                          <button
                            type="button"
                            onClick=${() => {
                              setError('');
                              setPassword('');
                              setConfirmPassword('');
                              setMode('forgot');
                            }}
                            className="text-xs text-lf-accent hover:underline"
                          >
                            Forgot password?
                          </button>
                        `}
                      </div>
                      <input
                        type="password"
                        required
                        minLength=${6}
                        value=${password}
                        onChange=${(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                      />
                    </div>

                    ${mode === 'forgot' &&
                    html`
                      <div>
                        <label className="block text-xs font-medium text-lf-text mb-1">Confirm new password</label>
                        <input
                          type="password"
                          required
                          minLength=${6}
                          value=${confirmPassword}
                          onChange=${(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                        />
                      </div>
                    `}

                    <div className="flex items-center gap-2">
                      <${Button} type="submit" disabled=${loading} className="flex-1" size="lg">
                        ${loading
                          ? 'Please wait...'
                          : mode === 'register'
                          ? 'Continue to Goal Setup'
                          : mode === 'forgot'
                          ? 'Reset Password & Sign In'
                          : 'Sign In'}
                      <//>
                      ${mode === 'forgot' &&
                      html`
                        <${Button}
                          variant="secondary"
                          size="lg"
                          onClick=${() => {
                            setError('');
                            setMode('login');
                          }}
                        >
                          Back
                        <//>
                      `}
                    </div>
                  </form>
                `
              : html`
                  <div className="pb-4 mb-5 border-b border-lf-border">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-semibold text-lf-text">Set your daily goal & first course</h2>
                      <${Badge} tone="accent">Step 2 of 2<//>
                    </div>
                    <p className="text-xs text-lf-muted mt-1">
                      Signed in as ${authedUser?.full_name}. Configure your daily target and import a playlist.
                    </p>
                  </div>

                  ${error &&
                  html`
                    <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      ${error}
                    </div>
                  `}

                  <form onSubmit=${handleSetupSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-lf-text mb-1">
                        Daily study goal (minutes)
                      </label>
                      <div className="flex items-center gap-2">
                        ${[25, 45, 60, 90].map(
                          (m) => html`
                            <button
                              key=${m}
                              type="button"
                              onClick=${() => setTargetMinutes(m)}
                              className=${`px-3 py-1.5 text-xs rounded-lg border ${
                                Number(targetMinutes) === m
                                  ? 'bg-lf-soft border-lf-accent text-lf-accent font-medium'
                                  : 'bg-lf-surface border-lf-border text-lf-muted'
                              }`}
                            >
                              ${m}m
                            </button>
                          `
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-lf-text mb-1">
                        First YouTube playlist or video URL
                      </label>
                      <input
                        type="text"
                        value=${playlistUrl}
                        onChange=${(e) => setPlaylistUrl(e.target.value)}
                        placeholder="https://www.youtube.com/playlist?list=... or https://youtu.be/..."
                        className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                      />
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick=${() => setPlaylistUrl('PL-learnflow-ds-algo')}
                          className="text-[11px] px-2 py-1 rounded bg-lf-soft border border-lf-border text-lf-muted hover:text-lf-text"
                        >
                          Sample: Data Structures & Algorithms
                        </button>
                        <button
                          type="button"
                          onClick=${() => setPlaylistUrl('PL-learnflow-fastapi')}
                          className="text-[11px] px-2 py-1 rounded bg-lf-soft border border-lf-border text-lf-muted hover:text-lf-text"
                        >
                          Sample: FastAPI Backend Engineering
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <${Button} type="submit" disabled=${loading} className="flex-1" size="lg">
                        ${loading ? 'Setting up...' : 'Launch Workspace'}
                      <//>
                      <${Button}
                        variant="secondary"
                        disabled=${loading}
                        onClick=${() => {
                          setPlaylistUrl('');
                          onAuthSuccess(authedUser);
                        }}
                      >
                        Skip for now
                      <//>
                    </div>
                  </form>
                `}
          <//>
        </div>
      </div>
    </div>
  `;
}
