import React, { useEffect, useState } from 'react';
import { api, formatRelativeDate, html } from '../lib/api.js';
import { Badge, Button, Card, EmptyState, LoadingSkeleton, ProgressBar } from '../components/ui.js';

export function PracticePage({ initialLectureId, onNavigate, showToast }) {
  const [courses, setCourses] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [selectedLectureId, setSelectedLectureId] = useState(initialLectureId || '');
  const [difficulty, setDifficulty] = useState('medium');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [activeAssessment, setActiveAssessment] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [quizResult, setQuizResult] = useState(null);

  async function loadPracticeHub() {
    setLoading(true);
    try {
      const [cList, aList] = await Promise.all([api('/api/courses'), api('/api/assessments')]);
      const fullCourses = await Promise.all(cList.map((c) => api(`/api/courses/${c.id}`)));
      setCourses(fullCourses);
      setAssessments(aList);
      if (!selectedLectureId && fullCourses[0]?.lectures?.[0]) {
        setSelectedLectureId(String(fullCourses[0].lectures[0].id));
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPracticeHub();
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    if (!selectedLectureId) return;
    setError('');
    setGenerating(true);
    try {
      const created = await api('/api/assessments/generate', {
        method: 'POST',
        body: JSON.stringify({
          lecture_id: Number(selectedLectureId),
          difficulty,
          question_count: 4,
        }),
      });
      setActiveAssessment(created);
      setCurrentIndex(0);
      setAnswers({});
      setQuizResult(null);
      loadPracticeHub();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function openExistingAssessment(id) {
    try {
      const full = await api(`/api/assessments/${id}`);
      setActiveAssessment(full);
      setCurrentIndex(0);
      setAnswers({});
      setQuizResult(null);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleSubmitQuiz() {
    if (!activeAssessment) return;
    setSubmitting(true);
    try {
      const res = await api(`/api/assessments/${activeAssessment.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setQuizResult(res);
      showToast(`Assessment scored: ${res.score_percent}%`, 'success');
      loadPracticeHub();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return html`<${LoadingSkeleton} rows=${4} />`;

  // Screen 07: Quiz Results
  if (quizResult && activeAssessment) {
    return html`
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between">
          <div>
            <${Badge} tone=${quizResult.score_percent >= 70 ? 'success' : 'warning'}>
              ${quizResult.is_first_attempt ? 'First Attempt' : 'Repeat Practice'}
            <//>
            <h1 className="mt-2 text-2xl font-semibold text-lf-text">Quiz Results: ${quizResult.score_percent}%</h1>
            <p className="text-sm text-lf-muted">
              ${quizResult.correct_count} of ${quizResult.total_count} correct • ${activeAssessment.title}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <${Button}
              variant="secondary"
              onClick=${() => {
                setQuizResult(null);
                setCurrentIndex(0);
                setAnswers({});
              }}
            >
              Retry Quiz
            <//>
            <${Button} onClick=${() => onNavigate('revision')}>Review Weak Topics<//>
          </div>
        </div>

        <div className="space-y-4">
          ${quizResult.results_detail.map(
            (r, idx) => html`
              <${Card} key=${r.question_id}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-lf-muted">
                    Question ${idx + 1} • ${r.topic_name}
                  </span>
                  <${Badge} tone=${r.is_correct ? 'success' : 'danger'}>
                    ${r.is_correct ? 'Correct' : 'Needs Review'}
                  <//>
                </div>
                <p className="text-sm font-medium text-lf-text">${r.prompt}</p>
                <div className="mt-3 text-xs space-y-1">
                  <div className="text-lf-muted">
                    Your answer: <span className="text-lf-text font-medium">${r.user_answer || '(No answer)'}</span>
                  </div>
                  ${!r.is_correct &&
                  html`
                    <div className="text-emerald-700">
                      Expected: <span className="font-medium">${r.correct_answer}</span>
                    </div>
                  `}
                </div>
                <div className="mt-3 p-3 rounded-lg bg-lf-soft text-xs text-lf-text leading-relaxed">
                  <strong>Explanation:</strong> ${r.explanation}
                </div>
              <//>
            `
          )}
        </div>

        <${Button}
          variant="ghost"
          onClick=${() => {
            setActiveAssessment(null);
            setQuizResult(null);
          }}
        >
          ← Back to Practice Hub
        <//>
      </div>
    `;
  }

  // Screen 06: Active AI Practice Flow
  if (activeAssessment) {
    const qs = activeAssessment.questions || [];
    const q = qs[currentIndex];
    const progressPct = qs.length ? Math.round(((currentIndex + 1) / qs.length) * 100) : 0;

    return html`
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <${Badge} tone="accent">${activeAssessment.difficulty}<//>
              <${Badge} tone="neutral">Source: ${activeAssessment.grounding_source}<//>
            </div>
            <h1 className="mt-2 text-xl font-semibold text-lf-text">${activeAssessment.title}</h1>
          </div>
          <${Button} variant="ghost" size="sm" onClick=${() => setActiveAssessment(null)}>Exit<//>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-lf-muted">
            <span>Question ${currentIndex + 1} of ${qs.length}</span>
            <span>${progressPct}%</span>
          </div>
          <${ProgressBar} value=${progressPct} height="h-1.5" />
        </div>

        ${q &&
        html`
          <${Card} padding="p-6">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-lf-muted uppercase tracking-wide">
                ${q.question_type.replace('_', ' ')} • ${q.topic_name}
              </span>
            </div>
            <h2 className="text-base font-medium text-lf-text leading-relaxed">${q.prompt}</h2>

            <div className="mt-5">
              ${q.question_type === 'mcq' && Array.isArray(q.options)
                ? html`
                    <div className="space-y-2.5">
                      ${q.options.map((opt, idx) => {
                        const selected = answers[String(q.id)] === opt;
                        return html`
                          <button
                            key=${idx}
                            type="button"
                            onClick=${() => setAnswers({ ...answers, [String(q.id)]: opt })}
                            className=${`w-full text-left p-3.5 rounded-lg border text-sm transition-colors ${
                              selected
                                ? 'bg-lf-soft border-lf-accent text-lf-text font-medium'
                                : 'bg-lf-surface border-lf-border text-lf-text hover:bg-lf-soft/50'
                            }`}
                          >
                            ${opt}
                          </button>
                        `;
                      })}
                    </div>
                  `
                : html`
                    <textarea
                      rows=${4}
                      value=${answers[String(q.id)] || ''}
                      onChange=${(e) => setAnswers({ ...answers, [String(q.id)]: e.target.value })}
                      placeholder="Write your concise explanation..."
                      className="w-full p-3 text-sm bg-lf-surface border border-lf-border rounded-lg"
                    />
                  `}
            </div>

            <div className="mt-6 pt-4 border-t border-lf-border flex items-center justify-between">
              <${Button}
                variant="secondary"
                disabled=${currentIndex === 0}
                onClick=${() => setCurrentIndex(currentIndex - 1)}
              >
                Previous
              <//>
              ${currentIndex < qs.length - 1
                ? html`<${Button} onClick=${() => setCurrentIndex(currentIndex + 1)}>Next Question →<//>`
                : html`
                    <${Button} disabled=${submitting} onClick=${handleSubmitQuiz}>
                      ${submitting ? 'Scoring...' : 'Submit Assessment'}
                    <//>
                  `}
            </div>
          <//>
        `}
      </div>
    `;
  }

  // Practice Hub
  const allLectures = courses.flatMap((c) =>
    (c.lectures || []).map((l) => ({ ...l, courseTitle: c.title }))
  );

  return html`
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-lf-text">AI Practice</h1>
        <p className="text-sm text-lf-muted mt-0.5">
          Generate retrieval-practice questions grounded in your lecture transcripts and notes.
        </p>
      </div>

      <${Card}>
        <h2 className="text-sm font-semibold text-lf-text mb-3">Generate New Assessment</h2>
        ${error &&
        html`
          <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            ${error}
          </div>
        `}
        ${allLectures.length === 0
          ? html`
              <${EmptyState}
                title="Import a course first"
                description="Once you import a playlist, you can generate grounded MCQs and short-answer questions from any lecture."
                actionLabel="Go to My Courses"
                onAction=${() => onNavigate('courses')}
              />
            `
          : html`
              <form onSubmit=${handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-6">
                  <label className="block text-xs font-medium text-lf-text mb-1">Lecture</label>
                  <select
                    value=${selectedLectureId}
                    onChange=${(e) => setSelectedLectureId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                  >
                    ${allLectures.map(
                      (l) => html`<option key=${l.id} value=${l.id}>${l.courseTitle} — ${l.title}</option>`
                    )}
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-lf-text mb-1">Difficulty</label>
                  <select
                    value=${difficulty}
                    onChange=${(e) => setDifficulty(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <${Button} type="submit" disabled=${generating} className="w-full">
                    ${generating ? 'Generating...' : 'Start Practice'}
                  <//>
                </div>
              </form>
            `}
      <//>

      <${Card} padding="p-0">
        <div className="px-5 py-3.5 border-b border-lf-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-lf-text">Assessment History</h2>
          <span className="text-xs text-lf-muted">${assessments.length} generated</span>
        </div>
        ${assessments.length === 0
          ? html`<p className="p-5 text-sm text-lf-muted">No assessments generated yet.</p>`
          : html`
              <div className="divide-y divide-lf-border">
                ${assessments.map(
                  (a) => html`
                    <div key=${a.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-lf-text truncate">${a.title}</div>
                        <div className="text-xs text-lf-muted mt-0.5 flex items-center gap-2">
                          <span>${a.question_count} questions</span>
                          <span>•</span>
                          <span>Source: ${a.grounding_source}</span>
                          <span>•</span>
                          <span>${formatRelativeDate(a.created_at)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        ${a.latest_score !== null &&
                        html`<${Badge} tone=${a.latest_score >= 70 ? 'success' : 'warning'}>${a.latest_score}%<//>`}
                        <${Button} variant="secondary" size="sm" onClick=${() => openExistingAssessment(a.id)}>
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
  `;
}
