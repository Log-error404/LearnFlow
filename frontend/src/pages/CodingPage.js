import React, { useEffect, useRef, useState } from 'react';
import { api, formatRelativeDate, html } from '../lib/api.js';
import { Badge, Button, Card, LoadingSkeleton, Modal, Tabs } from '../components/ui.js';
import { MonacoEditor } from '../components/MonacoEditor.js';

const LANGUAGE_EXTENSIONS = [
  {
    id: 'python',
    name: 'Python 3',
    ext: '.py',
    monaco: 'python',
    runtime: true,
    desc: 'Pylance-style syntax + isolated Python 3.12 sandbox execution',
    template: '# Write your Python solution\nimport sys\n\nprint("Hello from Python!")\n',
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    ext: '.js',
    monaco: 'javascript',
    runtime: false,
    desc: 'ES2024 syntax highlighting & AI code review (no local Node runtime)',
    template: '// JavaScript (Editor + AI Review)\nfunction solve(input) {\n  return input;\n}\n',
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    ext: '.ts',
    monaco: 'typescript',
    runtime: false,
    desc: 'Typed JS syntax highlighting & AI complexity review',
    template: '// TypeScript (Editor + AI Review)\nfunction solve(nums: number[]): number {\n  return nums.length;\n}\n',
  },
  {
    id: 'cpp',
    name: 'C++',
    ext: '.cpp',
    monaco: 'cpp',
    runtime: false,
    desc: 'C++20 syntax highlighting & AI mentor feedback',
    template: '#include <iostream>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n',
  },
  {
    id: 'java',
    name: 'Java',
    ext: '.java',
    monaco: 'java',
    runtime: false,
    desc: 'Java syntax highlighting & AI mentor feedback',
    template: 'public class Solution {\n    public static void main(String[] args) {\n        System.out.println("Ready");\n    }\n}\n',
  },
  {
    id: 'go',
    name: 'Go',
    ext: '.go',
    monaco: 'go',
    runtime: false,
    desc: 'Go syntax highlighting & AI mentor feedback',
    template: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Ready")\n}\n',
  },
  {
    id: 'sql',
    name: 'SQL',
    ext: '.sql',
    monaco: 'sql',
    runtime: false,
    desc: 'SQL query highlighting & AI mentor feedback',
    template: '-- SQL Query\nSELECT 1;\n',
  },
];

export function CodingPage({ isDark = false, showToast }) {
  const [challenges, setChallenges] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [language, setLanguage] = useState('python');
  const [enabledLangs, setEnabledLangs] = useState(['python', 'javascript', 'typescript', 'cpp']);
  const [extModalOpen, setExtModalOpen] = useState(false);

  const [code, setCode] = useState('');
  const [leftTab, setLeftTab] = useState('problem');
  const [rightTab, setRightTab] = useState('terminal');
  const [terminalLayout, setTerminalLayout] = useState('below'); // below | beside
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [execResult, setExecResult] = useState(null);
  const [aiFeedback, setAiFeedback] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Integrated Terminal State
  const [termCommand, setTermCommand] = useState('');
  const [termRunning, setTermRunning] = useState(false);
  const [termStdin, setTermStdin] = useState('');
  const [termLines, setTermLines] = useState([
    { type: 'info', text: 'LearnFlow Integrated Terminal ready. Type "help" or "python solution.py".' },
  ]);
  const termEndRef = useRef(null);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [termLines]);

  async function loadList() {
    setLoading(true);
    try {
      const list = await api('/api/coding/challenges');
      setChallenges(list);
      if (list.length && !selectedId) {
        await loadChallenge(list[0].id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function loadChallenge(id) {
    setSelectedId(id);
    setExecResult(null);
    setAiFeedback(null);
    try {
      const detail = await api(`/api/coding/challenges/${id}`);
      setChallenge(detail);
      const lang = detail.default_language || 'python';
      setLanguage(lang);
      setCode(detail.latest_code || detail.starter_code?.[lang] || '');
      if (detail.test_cases?.[0]?.input_data) {
        setTermStdin(detail.test_cases[0].input_data);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  useEffect(() => {
    loadList();
  }, []);

  function switchLanguage(nextLang) {
    setLanguage(nextLang);
    if (!enabledLangs.includes(nextLang)) {
      setEnabledLangs([...enabledLangs, nextLang]);
    }
    const extMeta = LANGUAGE_EXTENSIONS.find((x) => x.id === nextLang);
    setCode(challenge?.starter_code?.[nextLang] || extMeta?.template || '');
  }

  function toggleExtension(langId) {
    if (langId === 'python') return; // always keep core Python enabled
    if (enabledLangs.includes(langId)) {
      const next = enabledLangs.filter((id) => id !== langId);
      setEnabledLangs(next);
      if (language === langId) {
        switchLanguage('python');
      }
    } else {
      setEnabledLangs([...enabledLangs, langId]);
    }
  }

  async function handleExecute(mode) {
    if (!challenge) return;
    setRunning(true);
    try {
      const res = await api(`/api/coding/challenges/${challenge.id}/execute`, {
        method: 'POST',
        body: JSON.stringify({ language, code, mode }),
      });
      if (mode === 'draft') {
        showToast('Draft saved', 'success');
      } else {
        setExecResult(res);
        setRightTab('results');
        setTermLines((prev) => [
          ...prev,
          { type: 'cmd', text: `$ ${mode === 'submit' ? 'submit' : 'run'} (${language})` },
          ...(res.stdout ? [{ type: 'out', text: res.stdout }] : []),
          ...(res.stderr ? [{ type: 'err', text: res.stderr }] : []),
          {
            type: res.status === 'passed' ? 'ok' : 'err',
            text: `Result: ${res.status.toUpperCase()} (${res.passed_count}/${res.total_count} passed)`,
          },
        ]);
        if (mode === 'submit') {
          loadChallenge(challenge.id);
          loadList();
        }
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setRunning(false);
    }
  }

  async function handleTerminalSubmit(e) {
    e.preventDefault();
    const cmd = termCommand.trim();
    if (!cmd) return;
    setTermCommand('');

    if (cmd.toLowerCase() === 'clear' || cmd.toLowerCase() === 'cls') {
      setTermLines([]);
      return;
    }

    setTermLines((prev) => [...prev, { type: 'cmd', text: `learnflow:~/workspace $ ${cmd}` }]);
    setTermRunning(true);
    try {
      const res = await api('/api/coding/terminal', {
        method: 'POST',
        body: JSON.stringify({
          command: cmd,
          language,
          code,
          stdin_data: termStdin,
        }),
      });
      const next = [];
      if (res.stdout) next.push({ type: 'out', text: res.stdout });
      if (res.stderr) next.push({ type: 'err', text: res.stderr });
      if (!res.stdout && !res.stderr) next.push({ type: 'info', text: '(no output)' });
      setTermLines((prev) => [...prev, ...next]);
    } catch (err) {
      setTermLines((prev) => [...prev, { type: 'err', text: err.message }]);
    } finally {
      setTermRunning(false);
    }
  }

  async function requestAiFeedback(mode) {
    if (!challenge) return;
    setAiLoading(true);
    setRightTab('ai');
    try {
      const res = await api('/api/ai/code-feedback', {
        method: 'POST',
        body: JSON.stringify({
          challenge_id: challenge.id,
          language,
          code,
          mode,
          stderr: execResult?.stderr || '',
        }),
      });
      setAiFeedback(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAiLoading(false);
    }
  }

  if (loading) return html`<${LoadingSkeleton} rows=${4} />`;

  const currentLangMeta = LANGUAGE_EXTENSIONS.find((x) => x.id === language) || LANGUAGE_EXTENSIONS[0];

  const terminalAndResultsPanel = html`
    <${Card} padding="p-4" className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <${Tabs}
          active=${rightTab}
          onChange=${setRightTab}
          tabs=${[
            { id: 'terminal', label: 'Terminal' },
            { id: 'results', label: 'Test Results' },
            { id: 'ai', label: 'AI Mentor' },
          ]}
        />
        <button
          type="button"
          onClick=${() => setTerminalLayout(terminalLayout === 'below' ? 'beside' : 'below')}
          className="text-[11px] px-2 py-1 rounded border border-lf-border text-lf-muted hover:text-lf-text hover:bg-lf-soft shrink-0"
          title="Toggle terminal position (below or beside editor)"
        >
          Layout: ${terminalLayout === 'below' ? 'Below' : 'Beside'}
        </button>
      </div>

      <div className="mt-3 flex-1">
        ${rightTab === 'terminal' &&
        html`
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-lf-muted">
              <span>File: <code className="font-mono text-lf-text">solution${currentLangMeta.ext}</code></span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick=${() => setTermCommand('python solution.py')}
                  className="px-2 py-0.5 rounded bg-lf-soft border border-lf-border hover:text-lf-text"
                >
                  python solution.py
                </button>
                <button
                  type="button"
                  onClick=${() => setTermCommand('ls')}
                  className="px-2 py-0.5 rounded bg-lf-soft border border-lf-border hover:text-lf-text"
                >
                  ls
                </button>
                <button
                  type="button"
                  onClick=${() => setTermLines([])}
                  className="px-2 py-0.5 rounded bg-lf-soft border border-lf-border hover:text-lf-text"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-lf-border bg-[#161817] text-[#E5E8E4] font-mono text-xs p-3 h-52 overflow-y-auto space-y-1.5">
              ${termLines.map((line, i) => {
                const cls =
                  line.type === 'cmd'
                    ? 'text-[#9ED3A6] font-medium'
                    : line.type === 'err'
                    ? 'text-red-400 whitespace-pre-wrap'
                    : line.type === 'ok'
                    ? 'text-emerald-400 font-medium'
                    : line.type === 'info'
                    ? 'text-[#9BA39D]'
                    : 'text-[#ECEEEB] whitespace-pre-wrap';
                return html`<div key=${i} className=${cls}>${line.text}</div>`;
              })}
              <div ref=${termEndRef} />
            </div>

            <form onSubmit=${handleTerminalSubmit} className="flex gap-2">
              <input
                type="text"
                value=${termCommand}
                onChange=${(e) => setTermCommand(e.target.value)}
                placeholder="Type command (e.g. python solution.py, python -c 'print(1+1)', help)"
                className="flex-1 px-3 py-1.5 text-xs font-mono bg-lf-surface border border-lf-border rounded-lg"
              />
              <${Button} type="submit" size="sm" disabled=${termRunning}>
                ${termRunning ? '...' : 'Run'}
              <//>
            </form>

            <div>
              <label className="block text-[11px] text-lf-muted mb-1">Terminal stdin (optional input)</label>
              <textarea
                rows=${2}
                value=${termStdin}
                onChange=${(e) => setTermStdin(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-lf-surface border border-lf-border rounded-lg"
              />
            </div>
          </div>
        `}

        ${rightTab === 'results' &&
        (execResult
          ? html`
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <${Badge} tone=${execResult.status === 'passed' ? 'success' : 'danger'}>
                    ${execResult.status.toUpperCase()}
                  <//>
                  <span className="text-xs text-lf-muted">
                    ${execResult.passed_count} / ${execResult.total_count} test cases passed
                  </span>
                </div>

                ${execResult.stderr &&
                html`
                  <pre className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-mono overflow-x-auto">
${execResult.stderr}
                  </pre>
                `}

                <div className="space-y-2 max-h-64 overflow-y-auto">
                  ${execResult.test_results.map(
                    (tc, idx) => html`
                      <div key=${idx} className="p-3 rounded-lg border border-lf-border text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-lf-text">
                            Test Case ${idx + 1} ${tc.is_hidden ? '(Hidden)' : ''}
                          </span>
                          <${Badge} tone=${tc.passed ? 'success' : 'danger'}>
                            ${tc.passed ? 'Passed' : 'Failed'}
                          <//>
                        </div>
                        ${!tc.is_hidden &&
                        html`
                          <div className="font-mono text-[11px] text-lf-muted">
                            Input: ${tc.input.replace(/\n/g, ' | ')} • Expected: ${tc.expected} • Actual: ${tc.actual || '(empty)'}
                          </div>
                        `}
                      </div>
                    `
                  )}
                </div>
              </div>
            `
          : html`<p className="text-xs text-lf-muted">Run or submit your code to see test-case results.</p>`)}

        ${rightTab === 'ai' &&
        html`
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <${Button} variant="secondary" size="sm" disabled=${aiLoading} onClick=${() => requestAiFeedback('hint')}>
                Progressive Hint
              <//>
              <${Button} variant="secondary" size="sm" disabled=${aiLoading} onClick=${() => requestAiFeedback('explain_error')}>
                Explain Error
              <//>
              <${Button} variant="secondary" size="sm" disabled=${aiLoading} onClick=${() => requestAiFeedback('review_complexity')}>
                Review Complexity
              <//>
              <${Button} variant="ghost" size="sm" disabled=${aiLoading} onClick=${() => requestAiFeedback('solution')}>
                Provide Corrected Code
              <//>
            </div>
            ${aiLoading && html`<p className="text-xs text-lf-muted">Analyzing your code...</p>`}
            ${aiFeedback &&
            html`
              <div className="p-3.5 rounded-lg bg-lf-soft border border-lf-border space-y-1.5">
                <div className="flex justify-between text-[11px] text-lf-muted">
                  <span className="uppercase font-medium">${aiFeedback.mode.replace('_', ' ')}</span>
                  <span>${aiFeedback.provider_model}</span>
                </div>
                <pre className="text-xs text-lf-text whitespace-pre-wrap font-sans leading-relaxed">
${aiFeedback.feedback}
                </pre>
              </div>
            `}
          </div>
        `}
      </div>
    <//>
  `;

  return html`
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-lf-text">Coding Workspace</h1>
          <p className="text-sm text-lf-muted mt-0.5">
            Monaco Editor with VS Code-style language extensions and an integrated isolated terminal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <${Button} variant="secondary" size="sm" onClick=${() => setExtModalOpen(true)}>
            Extensions (${enabledLangs.length})
          <//>
          <select
            value=${selectedId || ''}
            onChange=${(e) => loadChallenge(Number(e.target.value))}
            className="px-3 py-2 text-sm bg-lf-surface border border-lf-border rounded-lg"
          >
            ${challenges.map(
              (c) => html`
                <option key=${c.id} value=${c.id}>
                  ${c.solved ? '✓ ' : ''}${c.title} (${c.difficulty})
                </option>
              `
            )}
          </select>
        </div>
      </div>

      ${challenge &&
      html`
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-4 space-y-4">
            <${Card}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <${Badge} tone="neutral">${challenge.topic_name}<//>
                <${Badge} tone=${challenge.difficulty === 'easy' ? 'success' : 'accent'}>
                  ${challenge.difficulty}
                <//>
              </div>
              <h2 className="text-lg font-semibold text-lf-text">${challenge.title}</h2>

              <div className="mt-3">
                <${Tabs}
                  active=${leftTab}
                  onChange=${setLeftTab}
                  tabs=${[
                    { id: 'problem', label: 'Problem' },
                    { id: 'hints', label: `Hints (${challenge.hints?.length || 0})` },
                    { id: 'history', label: `Submissions (${challenge.submissions?.length || 0})` },
                  ]}
                />
              </div>

              <div className="mt-4 text-sm text-lf-text space-y-4">
                ${leftTab === 'problem' &&
                html`
                  <p className="leading-relaxed">${challenge.statement}</p>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase text-lf-muted">Examples</div>
                    ${(challenge.examples || []).map(
                      (ex, i) => html`
                        <div key=${i} className="p-3 rounded-lg bg-lf-soft border border-lf-border font-mono text-xs space-y-1">
                          <div><strong>Input:</strong> ${ex.input.replace(/\n/g, ' | ')}</div>
                          <div><strong>Output:</strong> ${ex.output}</div>
                          ${ex.explanation && html`<div className="font-sans text-lf-muted">${ex.explanation}</div>`}
                        </div>
                      `
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold uppercase text-lf-muted">Constraints</div>
                    <ul className="list-disc pl-5 text-xs text-lf-muted space-y-1">
                      ${(challenge.constraints || []).map((c, i) => html`<li key=${i}>${c}</li>`)}
                    </ul>
                  </div>
                `}

                ${leftTab === 'hints' &&
                html`
                  <div className="space-y-2">
                    ${(challenge.hints || []).map(
                      (h, i) => html`
                        <div key=${i} className="p-3 rounded-lg bg-lf-soft border border-lf-border text-xs">
                          <strong>Hint ${i + 1}:</strong> ${h}
                        </div>
                      `
                    )}
                  </div>
                `}

                ${leftTab === 'history' &&
                html`
                  ${challenge.submissions?.length === 0
                    ? html`<p className="text-xs text-lf-muted">No submissions yet.</p>`
                    : html`
                        <div className="space-y-2">
                          ${challenge.submissions.map(
                            (s) => html`
                              <div key=${s.id} className="p-3 rounded-lg border border-lf-border flex items-center justify-between text-xs">
                                <div>
                                  <${Badge} tone=${s.status === 'passed' ? 'success' : 'danger'}>${s.status}<//>
                                  <span className="ml-2 text-lf-text font-medium">
                                    ${s.passed_count}/${s.total_count} passed
                                  </span>
                                </div>
                                <span className="text-lf-muted">${formatRelativeDate(s.created_at)}</span>
                              </div>
                            `
                          )}
                        </div>
                      `}
                `}
              </div>
            <//>
          </div>

          <div className=${`xl:col-span-8 grid gap-4 ${terminalLayout === 'beside' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
            <div className=${terminalLayout === 'beside' ? 'lg:col-span-7' : ''}>
              <${Card} padding="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-lf-border mb-3">
                  <div className="flex items-center gap-2">
                    <select
                      value=${language}
                      onChange=${(e) => switchLanguage(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-lf-surface border border-lf-border rounded-lg"
                    >
                      ${LANGUAGE_EXTENSIONS.filter((x) => enabledLangs.includes(x.id)).map(
                        (lang) => html`
                          <option key=${lang.id} value=${lang.id}>
                            ${lang.name} (${lang.ext}) ${lang.runtime ? '• Sandbox' : '• Syntax'}
                          </option>
                        `
                      )}
                    </select>
                    <${Button} variant="ghost" size="sm" onClick=${() => switchLanguage(language)}>
                      Reset
                    <//>
                    <${Button} variant="ghost" size="sm" onClick=${() => handleExecute('draft')}>
                      Save Draft
                    <//>
                  </div>

                  <div className="flex items-center gap-2">
                    <${Button} variant="secondary" size="sm" disabled=${running} onClick=${() => handleExecute('run')}>
                      ${running ? 'Running...' : 'Run Tests'}
                    <//>
                    <${Button} size="sm" disabled=${running} onClick=${() => handleExecute('submit')}>
                      Submit
                    <//>
                  </div>
                </div>

                <${MonacoEditor}
                  value=${code}
                  onChange=${setCode}
                  language=${currentLangMeta.monaco}
                  isDark=${isDark}
                  height=${terminalLayout === 'beside' ? '440px' : '320px'}
                />
              <//>
            </div>

            <div className=${terminalLayout === 'beside' ? 'lg:col-span-5' : ''}>
              ${terminalAndResultsPanel}
            </div>
          </div>
        </div>
      `}

      <${Modal} open=${extModalOpen} title="Language Extensions (VS Code Style)" onClose=${() => setExtModalOpen(false)} maxWidth="max-w-xl">
        <p className="text-xs text-lf-muted mb-4">
          Enable or disable language packs for Monaco Editor. Python 3 runs in the local isolated sandbox; other languages support syntax highlighting, starter templates, and AI code review.
        </p>
        <div className="divide-y divide-lf-border max-h-80 overflow-y-auto">
          ${LANGUAGE_EXTENSIONS.map((ext) => {
            const enabled = enabledLangs.includes(ext.id);
            return html`
              <div key=${ext.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-lf-text">${ext.name}</span>
                    <span className="text-xs font-mono text-lf-muted">${ext.ext}</span>
                    <${Badge} tone=${ext.runtime ? 'success' : 'neutral'}>
                      ${ext.runtime ? 'Sandbox Ready' : 'Syntax + AI'}
                    <//>
                  </div>
                  <div className="text-xs text-lf-muted mt-0.5">${ext.desc}</div>
                </div>
                <${Button}
                  size="sm"
                  variant=${enabled ? 'secondary' : 'primary'}
                  disabled=${ext.id === 'python'}
                  onClick=${() => toggleExtension(ext.id)}
                >
                  ${ext.id === 'python' ? 'Core' : enabled ? 'Enabled' : 'Enable'}
                <//>
              </div>
            `;
          })}
        </div>
      <//>
    </div>
  `;
}
