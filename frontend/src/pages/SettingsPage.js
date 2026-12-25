import React, { useState } from 'react';
import { api, html } from '../lib/api.js';
import { THEMES } from '../lib/themes.js';
import { Button, Card } from '../components/ui.js';

export function SettingsPage({ user, onUserUpdated, onLogout, showToast }) {
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [roleTitle, setRoleTitle] = useState(user?.role_title || '');
  const [targetMinutes, setTargetMinutes] = useState(user?.daily_goal?.target_minutes || 45);
  const [targetLectures, setTargetLectures] = useState(user?.daily_goal?.target_lectures || 2);
  const [theme, setTheme] = useState(user?.theme || 'light');
  const [dailyReminder, setDailyReminder] = useState(user?.notifications?.daily_goal_reminder ?? true);
  const [revisionReminder, setRevisionReminder] = useState(user?.notifications?.revision_due_reminder ?? true);
  const [reminderTime, setReminderTime] = useState(user?.notifications?.reminder_time || '19:00');
  const [saving, setSaving] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName,
          role_title: roleTitle,
          target_minutes: Number(targetMinutes),
          target_lectures: Number(targetLectures),
          theme,
          daily_goal_reminder: dailyReminder,
          revision_due_reminder: revisionReminder,
          reminder_time: reminderTime,
        }),
      });
      onUserUpdated(updated);
      showToast('Settings saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return html`
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-lf-text">Settings</h1>
        <p className="text-sm text-lf-muted mt-0.5">Manage your profile, learning goals, reminders, and privacy.</p>
      </div>

      <form onSubmit=${handleSave} className="space-y-6">
        <${Card}>
          <h2 className="text-sm font-semibold text-lf-text mb-4">Profile & Appearance</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Full Name</label>
              <input
                type="text"
                value=${fullName}
                onChange=${(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Role / Focus</label>
              <input
                type="text"
                value=${roleTitle}
                onChange=${(e) => setRoleTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Email</label>
              <input
                type="text"
                disabled
                value=${user?.email || ''}
                className="w-full px-3 py-2 text-sm bg-lf-soft border border-lf-border rounded-lg text-lf-muted"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Theme</label>
              <select
                value=${theme}
                onChange=${(e) => setTheme(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
              >
                ${THEMES.map((t) => html`<option key=${t.id} value=${t.id}>${t.name}</option>`)}
              </select>
            </div>
          </div>
        <//>

        <${Card}>
          <h2 className="text-sm font-semibold text-lf-text mb-4">Goals & Reminders</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Daily Minutes</label>
              <input
                type="number"
                min=${10}
                max=${600}
                value=${targetMinutes}
                onChange=${(e) => setTargetMinutes(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Daily Lectures</label>
              <input
                type="number"
                min=${1}
                max=${30}
                value=${targetLectures}
                onChange=${(e) => setTargetLectures(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-lf-text mb-1">Reminder Time</label>
              <input
                type="time"
                value=${reminderTime}
                onChange=${(e) => setReminderTime(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked=${dailyReminder}
                onChange=${(e) => setDailyReminder(e.target.checked)}
                className="rounded border-lf-border accent-lf-accent"
              />
              <span className="text-lf-text">Daily study goal reminder</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked=${revisionReminder}
                onChange=${(e) => setRevisionReminder(e.target.checked)}
                className="rounded border-lf-border accent-lf-accent"
              />
              <span className="text-lf-text">Spaced-repetition revision due reminder</span>
            </label>
          </div>
        <//>

        <${Card}>
          <h2 className="text-sm font-semibold text-lf-text mb-2">Privacy & Account</h2>
          <p className="text-xs text-lf-muted mb-4">
            All notes, bookmarks, quiz attempts, and code submissions are scoped strictly to your authenticated user ID.
          </p>
          <div className="flex items-center justify-between">
            <${Button} variant="secondary" onClick=${onLogout}>Sign Out<//>
            <${Button} type="submit" disabled=${saving}>${saving ? 'Saving...' : 'Save Settings'}<//>
          </div>
        <//>
      </form>
    </div>
  `;
}
