import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, formatDuration, getToken, html, setToken } from './lib/api.js';
import { Button, Modal, ToastBanner } from './components/ui.js';
import { OnboardingPage } from './pages/OnboardingPage.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { CoursesPage } from './pages/CoursesPage.js';
import { CourseDetailPage } from './pages/CourseDetailPage.js';
import { LectureRoomPage } from './pages/LectureRoomPage.js';
import { PracticePage } from './pages/PracticePage.js';
import { CodingPage } from './pages/CodingPage.js';
import { RevisionPage } from './pages/RevisionPage.js';
import { AnalyticsPage } from './pages/AnalyticsPage.js';
import { ThemesPage } from './pages/ThemesPage.js';
import { SettingsPage } from './pages/SettingsPage.js';
import { applyThemeToDocument, getThemeById } from './lib/themes.js';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview' },
  { id: 'courses', label: 'My Courses' },
  { id: 'practice', label: 'Practice' },
  { id: 'coding', label: 'Coding Workspace' },
  { id: 'revision', label: 'Revision' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'themes', label: 'Themes' },
  { id: 'settings', label: 'Settings' },
];

function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [route, setRoute] = useState({ page: 'overview', params: {} });
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('learnflow_theme') || 'light');

  // Focus / Study Session Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Global Search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);

  function showToast(message, type = 'info') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3600);
  }

  useEffect(() => {
    if (user?.theme) {
      setTheme(user.theme);
    }
  }, [user?.theme]);

  useEffect(() => {
    localStorage.setItem('learnflow_theme', theme);
    applyThemeToDocument(theme);
  }, [theme]);

  async function selectTheme(nextThemeId) {
    setTheme(nextThemeId);
    const meta = getThemeById(nextThemeId);
    showToast(`Theme applied: ${meta.name}`, 'success');
    if (user) {
      try {
        const updated = await api('/api/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ theme: nextThemeId }),
        });
        setUser(updated);
      } catch {
        // local preference still applies
      }
    }
  }

  async function toggleTheme() {
    const current = getThemeById(theme);
    await selectTheme(current.isDark ? 'light' : 'dark');
  }

  useEffect(() => {
    async function bootstrap() {
      const token = getToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const me = await api('/api/auth/me');
        setUser(me);
      } catch {
        setToken('');
      } finally {
        setBooting(false);
      }
    }
    bootstrap();
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  async function toggleFocusTimer() {
    if (timerRunning) {
      setTimerRunning(false);
      if (elapsedSeconds >= 5) {
        try {
          await api('/api/progress/sessions', {
            method: 'POST',
            body: JSON.stringify({
              lecture_id: route.params?.lectureId || null,
              activity_type: route.page === 'coding' ? 'coding' : route.page === 'practice' ? 'quiz' : 'lecture',
              active_seconds: Math.min(1800, elapsedSeconds),
            }),
          });
          showToast(`Logged ${formatDuration(elapsedSeconds)} study session`, 'success');
        } catch {
          // ignore
        }
      }
      setElapsedSeconds(0);
    } else {
      setElapsedSeconds(0);
      setTimerRunning(true);
    }
  }

  async function handleGlobalSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const res = await api(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchResults(res);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function navigate(page, params = {}) {
    setRoute({ page, params });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    setRoute({ page: 'overview', params: {} });
  }

  if (booting) {
    return html`
      <div className="min-h-screen bg-lf-bg flex items-center justify-center text-sm text-lf-muted">
        Loading LearnFlow...
      </div>
    `;
  }

  if (!user) {
    return html`
      <${OnboardingPage}
        onAuthSuccess=${(u) => {
          setUser(u);
          navigate('overview');
        }}
        showToast=${showToast}
      />
      <${ToastBanner} toast=${toast} onDismiss=${() => setToast(null)} />
    `;
  }

  const activeThemeMeta = getThemeById(theme);
  const activeNavId =
    route.page === 'courseDetail' || route.page === 'lecture' ? 'courses' : route.page;

  return html`
    <div className="min-h-screen bg-lf-bg flex flex-col md:flex-row">
      <!-- Fixed Desktop Left Rail (1440px-first) -->
      <aside className="hidden md:flex md:flex-col md:w-60 md:fixed md:inset-y-0 bg-lf-surface border-r border-lf-border p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2 pt-1">
            <button
              type="button"
              onClick=${() => navigate('overview')}
              className="text-base font-semibold tracking-tight text-lf-text flex items-center gap-2"
            >
              <span className="w-6 h-6 rounded-md bg-lf-accent text-white text-xs flex items-center justify-center font-semibold">
                L
              </span>
              <span>LearnFlow</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick=${toggleTheme}
                title=${activeThemeMeta.isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="text-xs px-2 py-1 rounded border border-lf-border text-lf-muted hover:text-lf-text hover:bg-lf-soft"
              >
                ${activeThemeMeta.isDark ? 'Light' : 'Dark'}
              </button>
              <button
                type="button"
                onClick=${() => setSearchOpen(true)}
                title="Search courses, lectures, notes, questions"
                className="text-xs px-2 py-1 rounded border border-lf-border text-lf-muted hover:text-lf-text hover:bg-lf-soft"
              >
                Search
              </button>
            </div>
          </div>

          <nav className="space-y-1">
            ${NAV_ITEMS.map(
              (item) => html`
                <button
                  key=${item.id}
                  type="button"
                  onClick=${() => navigate(item.id)}
                  className=${`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeNavId === item.id
                      ? 'bg-lf-soft text-lf-text border border-lf-border/70'
                      : 'text-lf-muted hover:text-lf-text hover:bg-lf-soft/50 border border-transparent'
                  }`}
                >
                  ${item.label}
                </button>
              `
            )}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-lf-border">
          <div className="p-2.5 rounded-lg bg-lf-soft border border-lf-border flex items-center justify-between">
            <div>
              <div className="text-[11px] text-lf-muted">Focus Timer</div>
              <div className="text-xs font-mono font-medium text-lf-text">
                ${formatDuration(elapsedSeconds)}
              </div>
            </div>
            <${Button} size="sm" variant=${timerRunning ? 'danger' : 'secondary'} onClick=${toggleFocusTimer}>
              ${timerRunning ? 'Stop & Log' : 'Start'}
            <//>
          </div>

          <button
            type="button"
            onClick=${() => navigate('settings')}
            className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-lf-soft flex items-center gap-2.5"
          >
            <div className="w-7 h-7 rounded-full bg-lf-accent text-white text-xs font-semibold flex items-center justify-center shrink-0">
              ${(user.full_name || 'L')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-lf-text truncate">${user.full_name}</div>
              <div className="text-[11px] text-lf-muted truncate">${user.email}</div>
            </div>
          </button>
        </div>
      </aside>

      <!-- Mobile Top Header -->
      <header className="md:hidden bg-lf-surface border-b border-lf-border px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <button type="button" onClick=${() => navigate('overview')} className="font-semibold text-sm text-lf-text">
          LearnFlow
        </button>
        <div className="flex items-center gap-2">
          <${Button} size="sm" variant="secondary" onClick=${toggleTheme}>
            ${activeThemeMeta.isDark ? 'Light' : 'Dark'}
          <//>
          <${Button} size="sm" variant="secondary" onClick=${() => setSearchOpen(true)}>Search<//>
          <${Button} size="sm" variant=${timerRunning ? 'danger' : 'secondary'} onClick=${toggleFocusTimer}>
            ${timerRunning ? formatDuration(elapsedSeconds) : 'Timer'}
          <//>
        </div>
      </header>

      <!-- Main Content -->
      <main className="flex-1 md:pl-60 pb-20 md:pb-10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
          ${route.page === 'overview' &&
          html`<${DashboardPage} user=${user} onNavigate=${navigate} showToast=${showToast} />`}
          ${route.page === 'courses' &&
          html`<${CoursesPage} onNavigate=${navigate} showToast=${showToast} />`}
          ${route.page === 'courseDetail' &&
          html`<${CourseDetailPage} courseId=${route.params.courseId} onNavigate=${navigate} showToast=${showToast} />`}
          ${route.page === 'lecture' &&
          html`<${LectureRoomPage}
            courseId=${route.params.courseId}
            lectureId=${route.params.lectureId}
            onNavigate=${navigate}
            showToast=${showToast}
          />`}
          ${route.page === 'practice' &&
          html`<${PracticePage}
            initialLectureId=${route.params?.lectureId}
            onNavigate=${navigate}
            showToast=${showToast}
          />`}
          ${route.page === 'coding' && html`<${CodingPage} isDark=${activeThemeMeta.isDark} showToast=${showToast} />`}
          ${route.page === 'revision' &&
          html`<${RevisionPage} onNavigate=${navigate} showToast=${showToast} />`}
          ${route.page === 'analytics' &&
          html`<${AnalyticsPage} onNavigate=${navigate} showToast=${showToast} />`}
          ${route.page === 'themes' &&
          html`<${ThemesPage} currentThemeId=${theme} onSelectTheme=${selectTheme} />`}
          ${route.page === 'settings' &&
          html`<${SettingsPage}
            user=${user}
            onUserUpdated=${setUser}
            onLogout=${handleLogout}
            showToast=${showToast}
          />`}
        </div>
      </main>

      <!-- Mobile Bottom Nav (prioritizing courses/video, practice, revision, overview) -->
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-lf-surface border-t border-lf-border flex justify-around py-2 z-30">
        ${[
          { id: 'overview', label: 'Overview' },
          { id: 'courses', label: 'Courses' },
          { id: 'practice', label: 'Practice' },
          { id: 'revision', label: 'Revision' },
          { id: 'coding', label: 'Code' },
        ].map(
          (item) => html`
            <button
              key=${item.id}
              type="button"
              onClick=${() => navigate(item.id)}
              className=${`text-xs px-2 py-1 rounded ${
                activeNavId === item.id ? 'text-lf-accent font-semibold' : 'text-lf-muted'
              }`}
            >
              ${item.label}
            </button>
          `
        )}
      </nav>

      <!-- Global Search Modal -->
      <${Modal} open=${searchOpen} title="Search Workspace" onClose=${() => setSearchOpen(false)} maxWidth="max-w-xl">
        <form onSubmit=${handleGlobalSearch} className="flex gap-2">
          <input
            type="search"
            autoFocus
            value=${searchQuery}
            onChange=${(e) => setSearchQuery(e.target.value)}
            placeholder="Search courses, lectures, notes, or questions..."
            className="flex-1 px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
          />
          <${Button} type="submit" size="sm">Search<//>
        </form>
        ${searchResults &&
        html`
          <div className="mt-4 space-y-3 max-h-80 overflow-y-auto text-xs">
            ${searchResults.courses.map(
              (c) => html`
                <button
                  key=${`c-${c.id}`}
                  type="button"
                  onClick=${() => {
                    setSearchOpen(false);
                    navigate('courseDetail', { courseId: c.id });
                  }}
                  className="w-full text-left p-2.5 rounded-lg border border-lf-border hover:bg-lf-soft flex justify-between"
                >
                  <span className="font-medium text-lf-text">${c.title}</span>
                  <span className="text-lf-muted">Course</span>
                </button>
              `
            )}
            ${searchResults.lectures.map(
              (l) => html`
                <button
                  key=${`l-${l.id}`}
                  type="button"
                  onClick=${() => {
                    setSearchOpen(false);
                    navigate('lecture', { courseId: l.course_id, lectureId: l.id });
                  }}
                  className="w-full text-left p-2.5 rounded-lg border border-lf-border hover:bg-lf-soft flex justify-between"
                >
                  <span className="font-medium text-lf-text">${l.title}</span>
                  <span className="text-lf-muted">Lecture</span>
                </button>
              `
            )}
            ${searchResults.notes.map(
              (n) => html`
                <div key=${`n-${n.id}`} className="p-2.5 rounded-lg bg-lf-soft border border-lf-border">
                  <div className="text-lf-muted">Note (${formatDuration(n.timestamp_seconds)})</div>
                  <div className="text-lf-text mt-0.5">${n.content}</div>
                </div>
              `
            )}
            ${searchResults.courses.length === 0 &&
            searchResults.lectures.length === 0 &&
            searchResults.notes.length === 0 &&
            searchResults.questions.length === 0 &&
            html`<p className="text-lf-muted py-2">No matching items found.</p>`}
          </div>
        `}
      <//>

      <${ToastBanner} toast=${toast} onDismiss=${() => setToast(null)} />
    </div>
  `;
}

createRoot(document.getElementById('root')).render(html`<${App} />`);
