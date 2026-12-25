import React, { useEffect, useState } from 'react';
import { api, formatDuration, html } from '../lib/api.js';
import { Badge, Button, Card, LoadingSkeleton, Tabs } from '../components/ui.js';

export function LectureRoomPage({ courseId, lectureId, onNavigate, showToast }) {
  const [course, setCourse] = useState(null);
  const [notes, setNotes] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);

  const [noteInput, setNoteInput] = useState('');
  const [noteTimestamp, setNoteTimestamp] = useState('0:00');
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [savingTranscript, setSavingTranscript] = useState(false);

  const [aiSummary, setAiSummary] = useState(null);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  async function loadRoom() {
    setLoading(true);
    try {
      const c = await api(`/api/courses/${courseId}`);
      setCourse(c);
      const targetLecId = lectureId || c.lectures?.[0]?.id;
      if (targetLecId) {
        const [nList, bList] = await Promise.all([
          api(`/api/notes?lecture_id=${targetLecId}`),
          api(`/api/bookmarks?lecture_id=${targetLecId}`),
        ]);
        setNotes(nList);
        setBookmarks(bList);
        const current = c.lectures.find((l) => l.id === targetLecId);
        setTranscriptDraft(current?.transcript_text || '');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setAiSummary(null);
    setAiAnswer(null);
    setAiError('');
    if (courseId) loadRoom();
  }, [courseId, lectureId]);

  if (loading) return html`<${LoadingSkeleton} rows=${4} />`;
  if (!course || !course.lectures?.length) return null;

  const currentIdx = Math.max(
    0,
    course.lectures.findIndex((l) => l.id === (lectureId || course.lectures[0].id))
  );
  const lecture = course.lectures[currentIdx];
  const prevLec = currentIdx > 0 ? course.lectures[currentIdx - 1] : null;
  const nextLec = currentIdx < course.lectures.length - 1 ? course.lectures[currentIdx + 1] : null;

  function parseTimestampToSeconds(str) {
    const parts = str.split(':').map((p) => parseInt(p, 10));
    if (parts.some(isNaN)) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return parts[0] || 0;
  }

  async function handleToggleComplete() {
    const nextStatus = lecture.status === 'completed' ? 'in_progress' : 'completed';
    try {
      await api(`/api/progress/lectures/${lecture.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, completion_source: 'manual' }),
      });
      showToast(nextStatus === 'completed' ? 'Lecture marked completed' : 'Marked in progress', 'success');
      loadRoom();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!noteInput.trim()) return;
    try {
      await api('/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          lecture_id: lecture.id,
          timestamp_seconds: parseTimestampToSeconds(noteTimestamp),
          content: noteInput.trim(),
        }),
      });
      setNoteInput('');
      const nList = await api(`/api/notes?lecture_id=${lecture.id}`);
      setNotes(nList);
      showToast('Timestamped note saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleAddBookmark(e) {
    e.preventDefault();
    if (!bookmarkLabel.trim()) return;
    try {
      await api('/api/bookmarks', {
        method: 'POST',
        body: JSON.stringify({
          lecture_id: lecture.id,
          timestamp_seconds: parseTimestampToSeconds(noteTimestamp),
          label: bookmarkLabel.trim(),
        }),
      });
      setBookmarkLabel('');
      const bList = await api(`/api/bookmarks?lecture_id=${lecture.id}`);
      setBookmarks(bList);
      showToast('Bookmark saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleSaveTranscript() {
    if (transcriptDraft.trim().length < 10) {
      showToast('Please enter at least 10 characters of lecture notes or transcript', 'error');
      return;
    }
    setSavingTranscript(true);
    try {
      await api(`/api/courses/lectures/${lecture.id}/transcript`, {
        method: 'PATCH',
        body: JSON.stringify({
          transcript_text: transcriptDraft.trim(),
          transcript_source: 'learner_notes',
        }),
      });
      showToast('Lecture source saved for grounded AI practice', 'success');
      loadRoom();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingTranscript(false);
    }
  }

  async function handleGenerateSummary() {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api('/api/ai/lecture-summary', {
        method: 'POST',
        body: JSON.stringify({ lecture_id: lecture.id }),
      });
      setAiSummary(res);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  }

  async function handleAskQuestion(e) {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api('/api/ai/ask-lecture', {
        method: 'POST',
        body: JSON.stringify({ lecture_id: lecture.id, question: aiQuestion.trim() }),
      });
      setAiAnswer(res);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  }

  return html`
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-lf-muted min-w-0">
          <button type="button" onClick=${() => onNavigate('courses')} className="hover:text-lf-text">
            Courses
          </button>
          <span>/</span>
          <button
            type="button"
            onClick=${() => onNavigate('courseDetail', { courseId: course.id })}
            className="hover:text-lf-text truncate max-w-[200px]"
          >
            ${course.title}
          </button>
          <span>/</span>
          <span className="text-lf-text truncate">Lecture ${lecture.position}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <${Button}
            variant="secondary"
            size="sm"
            disabled=${!prevLec}
            onClick=${() => prevLec && onNavigate('lecture', { courseId: course.id, lectureId: prevLec.id })}
          >
            ← Prev
          <//>
          <${Button}
            variant="secondary"
            size="sm"
            disabled=${!nextLec}
            onClick=${() => nextLec && onNavigate('lecture', { courseId: course.id, lectureId: nextLec.id })}
          >
            Next →
          <//>
          <${Button}
            variant=${lecture.status === 'completed' ? 'secondary' : 'primary'}
            size="sm"
            onClick=${handleToggleComplete}
          >
            ${lecture.status === 'completed' ? '✓ Completed' : 'Mark Completed'}
          <//>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          <div className="bg-black rounded-xl overflow-hidden border border-lf-border aspect-video">
            <iframe
              key=${lecture.youtube_video_id}
              className="w-full h-full"
              src=${`https://www.youtube.com/embed/${lecture.youtube_video_id}?rel=0`}
              title=${lecture.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-lf-text">${lecture.title}</h1>
              <div className="mt-1 flex items-center gap-2 text-xs text-lf-muted">
                <span>Duration: ${formatDuration(lecture.duration_seconds)}</span>
                <span>•</span>
                <span>Completion is tracked via explicit action (embed API does not expose full watch verification)</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <${Button}
                size="sm"
                onClick=${() => onNavigate('practice', { lectureId: lecture.id, lectureTitle: lecture.title })}
              >
                Generate AI Practice
              <//>
              <${Button} variant="secondary" size="sm" onClick=${() => onNavigate('coding')}>
                Coding IDE
              <//>
            </div>
          </div>

          <${Card} padding="p-5">
            <${Tabs}
              active=${activeTab}
              onChange=${setActiveTab}
              tabs=${[
                { id: 'overview', label: 'Overview' },
                { id: 'notes', label: `Notes (${notes.length})` },
                { id: 'transcript', label: 'Transcript / Source' },
                { id: 'bookmarks', label: `Bookmarks (${bookmarks.length})` },
                { id: 'ai', label: 'AI Assistant' },
              ]}
            />

            <div className="mt-4">
              ${activeTab === 'overview' &&
              html`
                <div className="space-y-3 text-sm text-lf-muted leading-relaxed">
                  <p>${lecture.description || 'No description provided for this lecture.'}</p>
                  <div className="pt-2 flex items-center gap-2">
                    <${Badge} tone=${lecture.transcript_text ? 'success' : 'warning'}>
                      Source: ${lecture.transcript_source}
                    <//>
                  </div>
                </div>
              `}

              ${activeTab === 'notes' &&
              html`
                <div className="space-y-4">
                  <form onSubmit=${handleAddNote} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value=${noteTimestamp}
                      onChange=${(e) => setNoteTimestamp(e.target.value)}
                      placeholder="0:00"
                      className="w-24 px-3 py-2 text-sm font-mono bg-lf-surface border border-lf-border rounded-lg"
                    />
                    <input
                      type="text"
                      value=${noteInput}
                      onChange=${(e) => setNoteInput(e.target.value)}
                      placeholder="Write a timestamped note..."
                      className="flex-1 px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                    />
                    <${Button} type="submit" size="sm">Add Note<//>
                  </form>
                  ${notes.length === 0
                    ? html`<p className="text-sm text-lf-muted">No notes for this lecture yet.</p>`
                    : html`
                        <div className="space-y-2">
                          ${notes.map(
                            (n) => html`
                              <div key=${n.id} className="p-3 rounded-lg bg-lf-soft/60 border border-lf-border flex items-start justify-between gap-3">
                                <div className="flex items-start gap-2.5">
                                  <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-lf-surface border border-lf-border text-lf-accent">
                                    ${formatDuration(n.timestamp_seconds)}
                                  </span>
                                  <p className="text-sm text-lf-text">${n.content}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick=${async () => {
                                    await api(`/api/notes/${n.id}`, { method: 'DELETE' });
                                    setNotes(notes.filter((x) => x.id !== n.id));
                                  }}
                                  className="text-xs text-lf-muted hover:text-red-600"
                                >
                                  Delete
                                </button>
                              </div>
                            `
                          )}
                        </div>
                      `}
                </div>
              `}

              ${activeTab === 'transcript' &&
              html`
                <div className="space-y-3">
                  <p className="text-xs text-lf-muted">
                    LearnFlow grounds AI summaries and quizzes strictly in this text (and your notes). If a transcript is unavailable, paste lecture notes or captions below.
                  </p>
                  <textarea
                    rows=${6}
                    value=${transcriptDraft}
                    onChange=${(e) => setTranscriptDraft(e.target.value)}
                    placeholder="Paste lecture transcript, captions, or key notes..."
                    className="w-full p-3 text-sm bg-lf-surface border border-lf-border rounded-lg"
                  />
                  <div className="flex justify-end">
                    <${Button} size="sm" disabled=${savingTranscript} onClick=${handleSaveTranscript}>
                      ${savingTranscript ? 'Saving...' : 'Save Lecture Source'}
                    <//>
                  </div>
                </div>
              `}

              ${activeTab === 'bookmarks' &&
              html`
                <div className="space-y-4">
                  <form onSubmit=${handleAddBookmark} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value=${noteTimestamp}
                      onChange=${(e) => setNoteTimestamp(e.target.value)}
                      placeholder="0:00"
                      className="w-24 px-3 py-2 text-sm font-mono bg-lf-surface border border-lf-border rounded-lg"
                    />
                    <input
                      type="text"
                      value=${bookmarkLabel}
                      onChange=${(e) => setBookmarkLabel(e.target.value)}
                      placeholder="Bookmark label (e.g., Key recurrence proof)"
                      className="flex-1 px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                    />
                    <${Button} type="submit" size="sm">Save Bookmark<//>
                  </form>
                  ${bookmarks.length === 0
                    ? html`<p className="text-sm text-lf-muted">No bookmarks yet.</p>`
                    : html`
                        <div className="space-y-2">
                          ${bookmarks.map(
                            (b) => html`
                              <div key=${b.id} className="p-3 rounded-lg bg-lf-soft/60 border border-lf-border flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                  <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-lf-surface border border-lf-border text-lf-accent">
                                    ${formatDuration(b.timestamp_seconds)}
                                  </span>
                                  <span className="text-sm font-medium text-lf-text">${b.label}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick=${async () => {
                                    await api(`/api/bookmarks/${b.id}`, { method: 'DELETE' });
                                    setBookmarks(bookmarks.filter((x) => x.id !== b.id));
                                  }}
                                  className="text-xs text-lf-muted hover:text-red-600"
                                >
                                  Remove
                                </button>
                              </div>
                            `
                          )}
                        </div>
                      `}
                </div>
              `}

              ${activeTab === 'ai' &&
              html`
                <div className="space-y-4">
                  ${aiError &&
                  html`
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      ${aiError}
                    </div>
                  `}

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-lf-muted">
                      Grounded in: <strong>${lecture.transcript_source}</strong> ${notes.length ? `+ ${notes.length} note(s)` : ''}
                    </span>
                    <${Button} size="sm" variant="secondary" disabled=${aiLoading} onClick=${handleGenerateSummary}>
                      ${aiLoading ? 'Working...' : 'Summarize Lecture'}
                    <//>
                  </div>

                  ${aiSummary &&
                  html`
                    <div className="p-4 rounded-lg bg-lf-soft border border-lf-border space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-lf-text">Grounded Summary</span>
                        <${Badge} tone="neutral">${aiSummary.provider_model}<//>
                      </div>
                      <p className="text-sm text-lf-text">${aiSummary.summary}</p>
                      <ul className="list-disc pl-5 text-sm text-lf-text space-y-1">
                        ${(aiSummary.key_takeaways || []).map((t, i) => html`<li key=${i}>${t}</li>`)}
                      </ul>
                    </div>
                  `}

                  <form onSubmit=${handleAskQuestion} className="flex gap-2">
                    <input
                      type="text"
                      value=${aiQuestion}
                      onChange=${(e) => setAiQuestion(e.target.value)}
                      placeholder="Ask a question about this lecture..."
                      className="flex-1 px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                    />
                    <${Button} type="submit" size="sm" disabled=${aiLoading}>Ask<//>
                  </form>

                  ${aiAnswer &&
                  html`
                    <div className="p-4 rounded-lg bg-lf-surface border border-lf-border space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-lf-muted">
                        <span>Source: ${aiAnswer.source_label}</span>
                        <span>${aiAnswer.provider_model}</span>
                      </div>
                      <p className="text-sm text-lf-text leading-relaxed">${aiAnswer.answer}</p>
                    </div>
                  `}
                </div>
              `}
            </div>
          <//>
        </div>

        <div className="xl:col-span-4">
          <${Card} padding="p-0">
            <div className="px-4 py-3 border-b border-lf-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-lf-text">Playlist Navigation</h2>
              <span className="text-xs text-lf-muted">${course.completed_lectures}/${course.total_lectures}</span>
            </div>
            <div className="divide-y divide-lf-border max-h-[540px] overflow-y-auto">
              ${course.lectures.map(
                (l) => html`
                  <button
                    key=${l.id}
                    type="button"
                    onClick=${() => onNavigate('lecture', { courseId: course.id, lectureId: l.id })}
                    className=${`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                      l.id === lecture.id ? 'bg-lf-soft' : 'hover:bg-lf-soft/50'
                    }`}
                  >
                    <span
                      className=${`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center text-[10px] shrink-0 ${
                        l.status === 'completed'
                          ? 'bg-lf-accent border-lf-accent text-white'
                          : l.id === lecture.id
                          ? 'border-lf-accent text-lf-accent'
                          : 'border-lf-border text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-lf-text line-clamp-2">${l.position}. ${l.title}</div>
                      <div className="text-[11px] text-lf-muted mt-0.5">${formatDuration(l.duration_seconds)}</div>
                    </div>
                  </button>
                `
              )}
            </div>
          <//>
        </div>
      </div>
    </div>
  `;
}
