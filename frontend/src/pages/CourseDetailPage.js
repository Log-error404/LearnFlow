import React, { useEffect, useState } from 'react';
import { api, formatDuration, html } from '../lib/api.js';
import { Badge, Button, Card, LoadingSkeleton, ProgressBar } from '../components/ui.js';

export function CourseDetailPage({ courseId, onNavigate, showToast }) {
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  async function loadCourse() {
    setLoading(true);
    try {
      const data = await api(`/api/courses/${courseId}`);
      setCourse(data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (courseId) loadCourse();
  }, [courseId]);

  async function handleSync() {
    setSyncing(true);
    try {
      const updated = await api(`/api/courses/${courseId}/sync`, { method: 'POST' });
      setCourse(updated);
      showToast('Playlist synced while preserving your progress', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSyncing(false);
    }
  }

  async function toggleLectureStatus(lec) {
    const nextStatus = lec.status === 'completed' ? 'not_started' : 'completed';
    try {
      await api(`/api/progress/lectures/${lec.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, completion_source: 'manual' }),
      });
      loadCourse();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  if (loading) return html`<${LoadingSkeleton} rows=${5} />`;
  if (!course) return null;

  const statusTone = {
    completed: 'success',
    in_progress: 'accent',
    not_started: 'neutral',
  };
  const statusLabel = {
    completed: 'Completed',
    in_progress: 'In progress',
    not_started: 'Not started',
  };

  return html`
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-lf-muted">
        <button type="button" onClick=${() => onNavigate('courses')} className="hover:text-lf-text">
          My Courses
        </button>
        <span>/</span>
        <span className="text-lf-text truncate">${course.title}</span>
      </div>

      <${Card}>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 mb-2">
              <${Badge} tone="neutral">${course.category}<//>
              ${course.playlist_source?.is_mock && html`<${Badge} tone="warning">Sample Playlist<//>`}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-lf-text">${course.title}</h1>
            <p className="mt-2 text-sm text-lf-muted leading-relaxed">${course.description}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <${Button} variant="secondary" size="sm" disabled=${syncing} onClick=${handleSync}>
              ${syncing ? 'Syncing...' : 'Sync Playlist'}
            <//>
            ${course.lectures?.length > 0 &&
            html`
              <${Button}
                size="sm"
                onClick=${() =>
                  onNavigate('lecture', { courseId: course.id, lectureId: course.lectures[0].id })
                }
              >
                Start Watching
              <//>
            `}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-lf-border">
          <div className="flex items-center justify-between text-xs text-lf-muted mb-2">
            <span>${course.completed_lectures} of ${course.total_lectures} lectures completed</span>
            <span className="font-semibold text-lf-text">${course.progress_percent}%</span>
          </div>
          <${ProgressBar} value=${course.progress_percent} />
        </div>
      <//>

      <${Card} padding="p-0">
        <div className="px-5 py-3.5 border-b border-lf-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-lf-text">Ordered Lectures</h2>
          <span className="text-xs text-lf-muted">${course.lectures.length} items</span>
        </div>
        <div className="divide-y divide-lf-border">
          ${course.lectures.map(
            (lec) => html`
              <div key=${lec.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-lf-soft/40">
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick=${() => toggleLectureStatus(lec)}
                    title="Toggle completion"
                    className=${`w-5 h-5 rounded border flex items-center justify-center text-xs shrink-0 ${
                      lec.status === 'completed'
                        ? 'bg-lf-accent border-lf-accent text-white'
                        : 'border-lf-border bg-lf-surface text-transparent hover:border-lf-accent'
                    }`}
                  >
                    ✓
                  </button>
                  <span className="text-xs font-mono text-lf-muted w-6 shrink-0">
                    ${String(lec.position).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-lf-text truncate">${lec.title}</div>
                    <div className="text-xs text-lf-muted flex items-center gap-2 mt-0.5">
                      <span>${formatDuration(lec.duration_seconds)}</span>
                      <span>•</span>
                      <span>Transcript: ${lec.transcript_source}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <${Badge} tone=${statusTone[lec.status] || 'neutral'}>
                    ${statusLabel[lec.status] || lec.status}
                  <//>
                  <${Button}
                    variant="secondary"
                    size="sm"
                    onClick=${() => onNavigate('lecture', { courseId: course.id, lectureId: lec.id })}
                  >
                    Open
                  <//>
                </div>
              </div>
            `
          )}
        </div>
      <//>
    </div>
  `;
}
