import React, { useEffect, useState } from 'react';
import { api, html } from '../lib/api.js';
import { Badge, Button, Card, EmptyState, LoadingSkeleton, ProgressBar } from '../components/ui.js';

export function RevisionPage({ onNavigate, showToast }) {
  const [data, setData] = useState({ due_items: [], weak_topics: [] });
  const [loading, setLoading] = useState(true);
  const [revealedIds, setRevealedIds] = useState({});

  async function loadRevision() {
    setLoading(true);
    try {
      const res = await api('/api/revision');
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRevision();
  }, []);

  async function handleAction(itemId, action) {
    try {
      await api(`/api/revision/${itemId}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      showToast(
        action === 'understood' ? 'Marked as understood and scheduled forward' : 'Scheduled for tomorrow',
        'success'
      );
      loadRevision();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  if (loading) return html`<${LoadingSkeleton} rows=${4} />`;

  return html`
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-lf-text">Revision & Learning Memory</h1>
        <p className="text-sm text-lf-muted mt-0.5">
          Spaced-repetition queue prioritizing incorrect answers, failed test cases, and low-mastery topics.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-sm font-semibold text-lf-text">Spaced-Repetition Queue (${data.due_items.length})</h2>
          ${data.due_items.length === 0
            ? html`
                <${EmptyState}
                  title="No revision items due"
                  description="Items appear here automatically when you miss a quiz question or fail a coding submission."
                  actionLabel="Go to AI Practice"
                  onAction=${() => onNavigate('practice')}
                />
              `
            : data.due_items.map((item) => {
                const revealed = !!revealedIds[item.id];
                return html`
                  <${Card} key=${item.id}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <${Badge} tone=${item.priority === 'high' ? 'danger' : 'warning'}>
                          ${item.priority} priority
                        <//>
                        <${Badge} tone="neutral">${item.reason}<//>
                      </div>
                      <span className="text-xs text-lf-muted">Due: ${item.due_date}</span>
                    </div>

                    <h3 className="text-base font-semibold text-lf-text">${item.title}</h3>
                    ${item.quick_prompt &&
                    html`<p className="mt-2 text-sm text-lf-text bg-lf-soft p-3 rounded-lg border border-lf-border">${item.quick_prompt}</p>`}

                    ${revealed &&
                    item.quick_answer &&
                    html`
                      <div className="mt-3 p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
                        <strong>Key Explanation:</strong> ${item.quick_answer}
                      </div>
                    `}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <${Button}
                        variant="ghost"
                        size="sm"
                        onClick=${() => setRevealedIds({ ...revealedIds, [item.id]: !revealed })}
                      >
                        ${revealed ? 'Hide Explanation' : 'Reveal Explanation'}
                      <//>
                      <div className="flex items-center gap-2">
                        <${Button}
                          variant="secondary"
                          size="sm"
                          onClick=${() => handleAction(item.id, 'review_again')}
                        >
                          Schedule Another Review
                        <//>
                        <${Button} size="sm" onClick=${() => handleAction(item.id, 'understood')}>
                          Mark Understood
                        <//>
                      </div>
                    </div>
                  <//>
                `;
              })}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-sm font-semibold text-lf-text">Topic Mastery</h2>
          <${Card}>
            ${data.weak_topics.length === 0
              ? html`<p className="text-sm text-lf-muted">Complete quizzes or coding challenges to build your topic-level learning record.</p>`
              : html`
                  <div className="space-y-4">
                    ${data.weak_topics.map(
                      (t) => html`
                        <div key=${t.id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-lf-text">${t.name}</span>
                            <span className="text-lf-muted">
                              ${t.mastery_score}% (${t.correct_count}/${t.attempts_count})
                            </span>
                          </div>
                          <${ProgressBar} value=${t.mastery_score} height="h-1.5" />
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
