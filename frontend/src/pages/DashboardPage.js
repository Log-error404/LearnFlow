import React, { useEffect, useState } from 'react';
import { api, formatDuration, formatMinutes, formatRelativeDate, html } from '../lib/api.js';
import {
  ActivityBarChart,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingSkeleton,
  Modal,
  ProgressBar,
  StatTile,
} from '../components/ui.js';

export function DashboardPage({ user, onNavigate, showToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalMinutes, setGoalMinutes] = useState(user?.daily_goal?.target_minutes || 45);
  const [savingGoal, setSavingGoal] = useState(false);

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const res = await api('/api/progress/dashboard');
      setData(res);
      setGoalMinutes(res.metrics.target_minutes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleSaveGoal(e) {
    e.preventDefault();
    setSavingGoal(true);
    try {
      await api('/api/progress/daily-goal', {
        method: 'PATCH',
        body: JSON.stringify({ target_minutes: Number(goalMinutes) || 45 }),
      });
      setGoalModalOpen(false);
      showToast('Daily study goal updated', 'success');
      loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingGoal(false);
    }
  }

  if (loading) return html`<${LoadingSkeleton} rows=${4} />`;
  if (error) {
    return html`
      <${Card} className="border-red-200 bg-red-50/40">
        <div className="text-sm text-red-700">${error}</div>
        <${Button} variant="secondary" size="sm" className="mt-3" onClick=${loadDashboard}>Retry<//>
      <//>
    `;
  }

  const m = data.metrics;

  return html`
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-lf-text">
            Overview
          </h1>
          <p className="text-sm text-lf-muted mt-0.5">
            Welcome back, ${user?.full_name}. Keep your momentum steady.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <${Button} variant="secondary" size="sm" onClick=${() => setGoalModalOpen(true)}>
            Daily Goal: ${m.target_minutes}m
          <//>
          <${Button} size="sm" onClick=${() => onNavigate('courses')}>
            + Import Playlist
          <//>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <${StatTile}
          label="Lectures Completed"
          value=${`${m.lectures_completed} / ${m.total_lectures}`}
          helper="Across active courses"
        />
        <${StatTile}
          label="Course Progress"
          value=${`${m.course_progress_percent}%`}
          helper="Overall completion"
        />
        <${StatTile}
          label="Study Time"
          value=${formatMinutes(m.study_time_minutes)}
          helper="Measured active sessions"
        />
        <${StatTile}
          label="Current Streak"
          value=${`${m.current_streak}d`}
          helper=${`Longest: ${m.longest_streak}d`}
        />
        <${Card} padding="p-4" className="col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-lf-muted uppercase tracking-wide">Daily Goal</span>
            <span className="text-xs font-medium text-lf-accent">${m.daily_goal_percent}%</span>
          </div>
          <div className="mt-1.5 text-lg font-semibold text-lf-text">
            ${Math.round(m.today_minutes)} / ${m.target_minutes}m
          </div>
          <${ProgressBar} value=${m.daily_goal_percent} className="mt-2.5" height="h-1.5" />
        <//>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          ${data.continue_learning
            ? html`
                <${Card}>
                  <div className="flex items-center justify-between">
                    <${Badge} tone="accent">Continue Learning<//>
                    <span className="text-xs text-lf-muted">
                      ${formatDuration(data.continue_learning.duration_seconds)}
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="text-xs font-medium text-lf-muted">${data.continue_learning.course_title}</div>
                    <h2 className="mt-1 text-lg font-semibold text-lf-text">
                      ${data.continue_learning.lecture_title}
                    </h2>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="text-xs text-lf-muted">
                      ${data.continue_learning.status === 'in_progress'
                        ? `Last observed at ${formatDuration(data.continue_learning.last_observed_seconds)}`
                        : 'Ready to start'}
                    </span>
                    <${Button}
                      onClick=${() =>
                        onNavigate('lecture', {
                          courseId: data.continue_learning.course_id,
                          lectureId: data.continue_learning.lecture_id,
                        })
                      }
                    >
                      Resume Lecture →
                    <//>
                  </div>
                <//>
              `
            : html`
                <${EmptyState}
                  title="No active lectures yet"
                  description="Import a YouTube playlist or try one of our sample courses to begin your structured learning plan."
                  actionLabel="Go to My Courses"
                  onAction=${() => onNavigate('courses')}
                />
              `}

          <${Card}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-lf-text">Upcoming Lectures</h3>
                <p className="text-xs text-lf-muted">Next items in your active courses</p>
              </div>
              <${Button} variant="ghost" size="sm" onClick=${() => onNavigate('courses')}>View all<//>
            </div>
            ${data.upcoming_lectures.length === 0
              ? html`<p className="text-sm text-lf-muted py-4">You're all caught up on queued lectures.</p>`
              : html`
                  <div className="divide-y divide-lf-border">
                    ${data.upcoming_lectures.map(
                      (lec) => html`
                        <div
                          key=${lec.lecture_id}
                          className="py-3 flex items-center justify-between gap-3 hover:bg-lf-soft/50 px-2 rounded-lg transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-lf-muted truncate">${lec.course_title}</div>
                            <div className="text-sm font-medium text-lf-text truncate">${lec.lecture_title}</div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs text-lf-muted">${formatDuration(lec.duration_seconds)}</span>
                            <${Button}
                              variant="secondary"
                              size="sm"
                              onClick=${() =>
                                onNavigate('lecture', { courseId: lec.course_id, lectureId: lec.lecture_id })
                              }
                            >
                              Open
                            <//>
                          </div>
                        </div>
                      `
                    )}
                  </div>
                `}
          <//>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <${Card}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-lf-text">Weekly Study Activity</h3>
                <p className="text-xs text-lf-muted">Active minutes over the last 7 days</p>
              </div>
              <${Button} variant="ghost" size="sm" onClick=${() => onNavigate('analytics')}>Analytics<//>
            </div>
            <${ActivityBarChart} data=${data.weekly_activity} height=${130} />
          <//>

          <${Card}>
            <h3 className="text-sm font-semibold text-lf-text mb-3">Recent Activity</h3>
            ${data.recent_activity.length === 0
              ? html`<p className="text-sm text-lf-muted py-3">Complete a lecture, quiz, or coding challenge to see activity here.</p>`
              : html`
                  <div className="space-y-3">
                    ${data.recent_activity.map(
                      (item, idx) => html`
                        <div key=${idx} className="flex items-start justify-between gap-3 text-sm">
                          <div className="min-w-0">
                            <div className="font-medium text-lf-text truncate">${item.title}</div>
                            <div className="text-xs text-lf-muted truncate">${item.subtitle}</div>
                          </div>
                          <span className="text-xs text-lf-muted shrink-0">
                            ${formatRelativeDate(item.timestamp)}
                          </span>
                        </div>
                      `
                    )}
                  </div>
                `}
          <//>
        </div>
      </div>

      <${Modal} open=${goalModalOpen} title="Update Daily Study Goal" onClose=${() => setGoalModalOpen(false)}>
        <form onSubmit=${handleSaveGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-lf-text mb-1">Target minutes per day</label>
            <input
              type="number"
              min=${10}
              max=${600}
              value=${goalMinutes}
              onChange=${(e) => setGoalMinutes(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <${Button} variant="secondary" onClick=${() => setGoalModalOpen(false)}>Cancel<//>
            <${Button} type="submit" disabled=${savingGoal}>${savingGoal ? 'Saving...' : 'Save Goal'}<//>
          </div>
        </form>
      <//>
    </div>
  `;
}
