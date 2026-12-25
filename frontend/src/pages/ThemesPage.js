import React, { useState } from 'react';
import { html } from '../lib/api.js';
import { THEMES } from '../lib/themes.js';
import { Badge, Button, Card } from '../components/ui.js';

export function ThemesPage({ currentThemeId, onSelectTheme }) {
  const [filter, setFilter] = useState('all'); // all | light | dark

  const filtered = THEMES.filter((t) => {
    if (filter === 'light') return !t.isDark;
    if (filter === 'dark') return t.isDark;
    return true;
  });

  return html`
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-lf-text">Themes</h1>
          <p className="text-sm text-lf-muted mt-0.5">
            Choose from curated editorial and famous developer themes. Applies instantly across the workspace and Monaco Editor.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-lf-border bg-lf-surface p-1">
          ${[
            { id: 'all', label: `All (${THEMES.length})` },
            { id: 'light', label: 'Light' },
            { id: 'dark', label: 'Dark' },
          ].map(
            (f) => html`
              <button
                key=${f.id}
                type="button"
                onClick=${() => setFilter(f.id)}
                className=${`px-3 py-1 text-xs font-medium rounded-md ${
                  filter === f.id ? 'bg-lf-soft text-lf-text' : 'text-lf-muted hover:text-lf-text'
                }`}
              >
                ${f.label}
              </button>
            `
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        ${filtered.map((theme) => {
          const isActive = currentThemeId === theme.id;
          return html`
            <${Card}
              key=${theme.id}
              className=${`flex flex-col justify-between transition-all ${
                isActive ? 'ring-2 ring-offset-1 border-lf-accent' : ''
              }`}
            >
              <div>
                <!-- Mini Theme Preview -->
                <div
                  className="rounded-lg p-3 border mb-4"
                  style=${{
                    backgroundColor: theme.colors.bg,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold">LearnFlow</span>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded font-medium"
                      style=${{
                        backgroundColor: theme.colors.accent,
                        color: theme.colors.accentFg,
                      }}
                    >
                      Active
                    </span>
                  </div>
                  <div
                    className="rounded p-2.5 border text-[11px] space-y-1.5"
                    style=${{
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <div className="font-medium">Lecture 01 · Binary Search</div>
                    <div style=${{ color: theme.colors.muted }}>O(log n) time • O(1) space</div>
                    <div
                      className="h-1.5 rounded-full overflow-hidden"
                      style=${{ backgroundColor: theme.colors.soft }}
                    >
                      <div
                        className="h-full w-2/3"
                        style=${{ backgroundColor: theme.colors.accent }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-lf-text">${theme.name}</h2>
                  <${Badge} tone=${theme.isDark ? 'neutral' : 'accent'}>
                    ${theme.isDark ? 'Dark' : 'Light'}
                  <//>
                </div>
                <div className="text-xs text-lf-muted mt-0.5">by ${theme.author}</div>
                <p className="text-xs text-lf-muted mt-2 leading-relaxed">${theme.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-lf-border flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  ${[theme.colors.bg, theme.colors.surface, theme.colors.accent, theme.colors.text].map(
                    (hex, idx) => html`
                      <span
                        key=${idx}
                        title=${hex}
                        className="w-4 h-4 rounded-full border border-lf-border"
                        style=${{ backgroundColor: hex }}
                      />
                    `
                  )}
                </div>
                <${Button}
                  size="sm"
                  variant=${isActive ? 'secondary' : 'primary'}
                  onClick=${() => onSelectTheme(theme.id)}
                >
                  ${isActive ? '✓ Applied' : 'Apply Theme'}
                <//>
              </div>
            <//>
          `;
        })}
      </div>
    </div>
  `;
}
