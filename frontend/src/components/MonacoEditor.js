import React, { useEffect, useRef, useState } from 'react';
import { html } from '../lib/api.js';

export function MonacoEditor({ value, onChange, language = 'python', height = '360px', isDark = false }) {
  const containerRef = useRef(null);
  const editorRef = useRef(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    if (window.monaco?.editor) {
      window.monaco.editor.setTheme(isDark ? 'vs-dark' : 'vs');
    }
  }, [isDark]);

  useEffect(() => {
    let disposed = false;
    let timer = null;

    function initMonaco() {
      if (disposed || !containerRef.current) return;
      if (!window.require) {
        setFallbackMode(true);
        return;
      }
      window.require.config({
        paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs' },
      });
      window.require(
        ['vs/editor/editor.main'],
        () => {
          if (disposed || !containerRef.current || !window.monaco) return;
          if (editorRef.current) {
            editorRef.current.dispose();
          }
          editorRef.current = window.monaco.editor.create(containerRef.current, {
            value: value || '',
            language,
            theme: document.body.classList.contains('theme-dark') ? 'vs-dark' : 'vs',
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'JetBrains Mono', monospace",
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
          });
          editorRef.current.onDidChangeModelContent(() => {
            const next = editorRef.current.getValue();
            onChange(next);
          });
        },
        () => {
          if (!disposed) setFallbackMode(true);
        }
      );
    }

    if (window.require) {
      initMonaco();
    } else {
      timer = setTimeout(() => {
        if (window.require) initMonaco();
        else setFallbackMode(true);
      }, 1500);
    }

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      if (editorRef.current) {
        editorRef.current.dispose();
        editorRef.current = null;
      }
    };
  }, [language]);

  useEffect(() => {
    if (editorRef.current && value !== undefined && editorRef.current.getValue() !== value) {
      editorRef.current.setValue(value);
    }
  }, [value]);

  if (fallbackMode) {
    return html`
      <textarea
        value=${value}
        onChange=${(e) => onChange(e.target.value)}
        spellCheck=${false}
        style=${{ height }}
        className="w-full font-mono text-sm bg-lf-surface text-lf-text border border-lf-border rounded-lg p-3 focus:outline-none"
      />
    `;
  }

  return html`<div ref=${containerRef} style=${{ height }} className="w-full border border-lf-border rounded-lg overflow-hidden" />`;
}
