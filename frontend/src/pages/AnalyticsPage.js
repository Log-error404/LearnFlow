import React, { useEffect, useState } from 'react';
import { api, formatMinutes, formatRelativeDate, html } from '../lib/api.js';
import {
  ActivityBarChart,
  Badge,
  Button,
  Card,
  LoadingSkeleton,
  ProgressBar,
  StatTile,
} from '../components/ui.js';

export function AnalyticsPage({ onNavigate, showToast }) {
  const [period, setPeriod] = useState('week');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadAnalytics(selectedPeriod) {
    setLoading(true);
    try {
      const res = await api(`/api/analytics?period=${selectedPeriod}`);
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics(period);
  }, [period]);

  if (loading) return html`<${LoadingSkeleton} rows=${4} />`;
  if (!data) return null;

  return html`
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-lf-text">Learning Analytics</h1>
          <p className="text-sm text-lf-muted mt-0.5">
            Consistent measurement across study time, course progress, retrieval accuracy, and coding pass rate.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-lf-border bg-lf-surface p-1">
          ${['day', 'week', 'month'].map(
            (p) => html`
              <button
                key=${p}
                type="button"
                onClick=${() => setPeriod(p)}
                className=${`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  period === p ? 'bg-lf-soft text-lf-text' : 'text-lf-muted hover:text-lf-text'
                }`}
              >
                ${p}
              </button>
            `
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <${StatTile} label="Total Study Time" value=${formatMinutes(data.total_study_minutes)} helper="Active measured sessions" />
        <${StatTile}
          label="First-Attempt Accuracy"
          value=${`${data.quiz_stats.first_attempt_accuracy}%`}
          helper=${`Repeat: ${data.quiz_stats.repeat_attempt_accuracy}%`}
        />
        <${StatTile}
          label="Coding Pass Rate"
          value=${`${data.coding_stats.pass_rate}%`}
          helper=${`${data.coding_stats.passed_submissions}/${data.coding_stats.total_submissions} submissions`}
        />
        <${StatTile}
          label="Streak Record"
          value=${`${data.streaks.current_streak}d`}
          helper=${`Longest: ${data.streaks.longest_streak} days`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <${Card}>
            <h2 className="text-sm font-semibold text-lf-text mb-4 capitalize">${period}ly Learning Time</h2>
            <${ActivityBarChart} data=${data.study_series} height=${160} />
          <//>

          <${Card}>
            <h2 className="text-sm font-semibold text-lf-text mb-4">Course Completion</h2>
            ${data.course_breakdown.length === 0
              ? html`<p className="text-sm text-lf-muted">No courses imported yet.</p>`
              : html`
                  <div className="space-y-4">
                    ${data.course_breakdown.map(
                      (c) => html`
                        <div key=${c.course_id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <button
                              type="button"
                              onClick=${() => onNavigate('courseDetail', { courseId: c.course_id })}
                              className="font-medium text-lf-text hover:text-lf-accent text-left"
                            >
                              ${c.title}
                            </button>
                            <span className="text-lf-muted">
                              ${c.completed_lectures}/${c.total_lectures} (${c.progress_percent}%)
                            </span>
                          </div>
                          <${ProgressBar} value=${c.progress_percent} height="h-1.5" />
                        </div>
                      `
                    )}
                  </div>
                `}
          <//>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <${Card}>
            <h2 className="text-sm font-semibold text-lf-text mb-3">Strong & Weak Topics</h2>
            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-lf-muted uppercase mb-2">Needs Revision</div>
                ${data.weak_topics.length === 0
                  ? html`<p className="text-xs text-lf-muted">No weak topics flagged.</p>`
                  : html`
                      <div className="space-y-2">
                        ${data.weak_topics.map(
                          (t) => html`
                            <div key=${t.id} className="flex items-center justify-between text-xs p-2 rounded bg-lf-soft">
                              <span className="font-medium text-lf-text">${t.name}</span>
                              <div className="flex items-center gap-2">
                                <${Badge} tone="warning">${t.mastery}%<//>
                                <button
                                  type="button"
                                  onClick=${() => onNavigate('revision')}
                                  className="text-lf-accent hover:underline"
                                >
                                  Revise
                                </button>
                              </div>
                            </div>
                          `
                        )}
                      </div>
                    `}
              </div>

              <div>
                <div className="text-xs font-medium text-lf-muted uppercase mb-2">Strong Topics</div>
                ${data.strong_topics.length === 0
                  ? html`<p className="text-xs text-lf-muted">Keep practicing to build mastery.</p>`
                  : html`
                      <div className="flex flex-wrap gap-2">
                        ${data.strong_topics.map(
                          (t) => html`<${Badge} key=${t.id} tone="success">${t.name} (${t.mastery}%)<//>`
                        )}
                      </div>
                    `}
              </div>
            </div>
          <//>

          <${Card}>
            <h2 className="text-sm font-semibold text-lf-text mb-3">Recent Quiz Attempts</h2>
            ${data.quiz_stats.recent_attempts.length === 0
              ? html`<p className="text-xs text-lf-muted">No quiz attempts yet.</p>`
              : html`
                  <div className="divide-y divide-lf-border">
                    ${data.quiz_stats.recent_attempts.map(
                      (a) => html`
                        <div key=${a.id} className="py-2.5 flex items-center justify-between text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-lf-text truncate">${a.title}</div>
                            <div className="text-lf-muted">
                              ${a.is_first_attempt ? 'First attempt' : 'Repeat'} • ${formatRelativeDate(a.submitted_at)}
                            </div>
                          </div>
                          <${Badge} tone=${a.score_percent >= 70 ? 'success' : 'warning'}>${a.score_percent}%<//>
                        </div>
                      `
                    )}
                  </div>
                `}
          <//>
        </div>
      </div>
    </div>
  `;
}
