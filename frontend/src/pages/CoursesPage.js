import React, { useEffect, useState } from 'react';
import { api, formatDuration, html } from '../lib/api.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingSkeleton,
  Modal,
  ProgressBar,
} from '../components/ui.js';

export function CoursesPage({ onNavigate, showToast }) {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [category, setCategory] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');

  async function loadCourses() {
    setLoading(true);
    try {
      const rows = await api('/api/courses');
      setCourses(rows);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCourses();
  }, []);

  async function handleImport(e) {
    e.preventDefault();
    setImportError('');
    setImporting(true);
    try {
      const created = await api('/api/courses/import', {
        method: 'POST',
        body: JSON.stringify({
          playlist_url: playlistUrl.trim(),
          title: courseTitle.trim() || undefined,
          category: category.trim() || undefined,
        }),
      });
      setModalOpen(false);
      setPlaylistUrl('');
      setCourseTitle('');
      setCategory('');
      showToast(`Imported "${created.title}"`, 'success');
      onNavigate('courseDetail', { courseId: created.id });
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImporting(false);
    }
  }

  const filtered = courses.filter(
    (c) =>
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      (c.category || '').toLowerCase().includes(search.toLowerCase())
  );

  return html`
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-lf-text">My Courses</h1>
          <p className="text-sm text-lf-muted mt-0.5">
            Structured YouTube playlists with progress tracking and grounded practice.
          </p>
        </div>
        <${Button} onClick=${() => setModalOpen(true)}>+ Add Playlist / Video<//>
      </div>

      <div className="flex items-center gap-3">
        <input
          type="search"
          value=${search}
          onChange=${(e) => setSearch(e.target.value)}
          placeholder="Filter courses by title or category..."
          className="w-full max-w-md px-3.5 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
        />
      </div>

      ${loading
        ? html`<${LoadingSkeleton} rows=${3} />`
        : filtered.length === 0
        ? html`
            <${EmptyState}
              title=${courses.length === 0 ? 'No courses yet' : 'No matching courses'}
              description="Paste a public YouTube playlist URL to create a structured course, or load a sample course."
              actionLabel="Import Playlist"
              onAction=${() => setModalOpen(true)}
            />
          `
        : html`
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              ${filtered.map(
                (c) => html`
                  <${Card}
                    key=${c.id}
                    className="flex flex-col justify-between"
                    onClick=${() => onNavigate('courseDetail', { courseId: c.id })}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <${Badge} tone="neutral">${c.category}<//>
                        ${c.playlist_source?.is_mock && html`<${Badge} tone="warning">Sample Data<//>`}
                      </div>
                      <h3 className="text-base font-semibold text-lf-text line-clamp-2">${c.title}</h3>
                      <p className="mt-1.5 text-xs text-lf-muted line-clamp-2">${c.description || 'YouTube playlist course'}</p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-lf-border">
                      <div className="flex items-center justify-between text-xs text-lf-muted mb-1.5">
                        <span>${c.completed_lectures} / ${c.total_lectures} lectures</span>
                        <span className="font-medium text-lf-text">${c.progress_percent}%</span>
                      </div>
                      <${ProgressBar} value=${c.progress_percent} height="h-1.5" />
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-lf-muted">
                        <span>Total: ${formatDuration(c.total_duration_seconds)}</span>
                        <span className="text-lf-accent font-medium">Open Course →</span>
                      </div>
                    </div>
                  <//>
                `
              )}
            </div>
          `}

      <${Modal} open=${modalOpen} title="Add YouTube Playlist or Single Video" onClose=${() => setModalOpen(false)}>
        <form onSubmit=${handleImport} className="space-y-4">
          ${importError &&
          html`
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              ${importError}
            </div>
          `}
          <div>
            <label className="block text-xs font-medium text-lf-text mb-1">YouTube Playlist or Video URL</label>
            <input
              type="text"
              required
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
                Sample Playlist: DS & Algorithms
              </button>
              <button
                type="button"
                onClick=${() => setPlaylistUrl('PL-learnflow-fastapi')}
                className="text-[11px] px-2 py-1 rounded bg-lf-soft border border-lf-border text-lf-muted hover:text-lf-text"
              >
                Sample Playlist: FastAPI
              </button>
              <button
                type="button"
                onClick=${() => {
                  setPlaylistUrl('https://www.youtube.com/watch?v=RBSGKlAvoiM');
                  if (!courseTitle) setCourseTitle('Data Structures Easy to Advanced');
                }}
                className="text-[11px] px-2 py-1 rounded bg-lf-soft border border-lf-border text-lf-muted hover:text-lf-text"
              >
                Sample Single Video
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-lf-text mb-1">Course Title (optional)</label>
            <input
              type="text"
              value=${courseTitle}
              onChange=${(e) => setCourseTitle(e.target.value)}
              placeholder="Optional custom title (helpful for single videos)"
              className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-lf-text mb-1">Category (optional)</label>
            <input
              type="text"
              value=${category}
              onChange=${(e) => setCategory(e.target.value)}
              placeholder="e.g., Systems, Algorithms, Frontend"
              className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <${Button} variant="secondary" onClick=${() => setModalOpen(false)}>Cancel<//>
            <${Button} type="submit" disabled=${importing}>
              ${importing ? 'Importing Playlist...' : 'Import Course'}
            <//>
          </div>
        </form>
      <//>
    </div>
  `;
}
