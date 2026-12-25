import React from 'react';
import { html } from '../lib/api.js';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  ...rest
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed';
  const variants = {
    primary: 'bg-lf-accent text-white hover:bg-lf-accentHover border border-transparent',
    secondary: 'bg-lf-surface text-lf-text border border-lf-border hover:bg-lf-soft',
    ghost: 'bg-transparent text-lf-muted hover:text-lf-text hover:bg-lf-soft border border-transparent',
    danger: 'bg-red-600 text-white hover:bg-red-700 border border-transparent',
  };
  const sizes = {
    sm: 'text-xs px-2.5 py-1.5',
    md: 'text-sm px-3.5 py-2',
    lg: 'text-sm px-5 py-2.5',
  };
  return html`
    <button
      type=${type}
      disabled=${disabled}
      onClick=${onClick}
      className=${`${base} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      ...${rest}
    >
      ${children}
    </button>
  `;
}

export function Card({ children, className = '', padding = 'p-5', onClick }) {
  return html`
    <div
      onClick=${onClick}
      className=${`bg-lf-surface border border-lf-border rounded-xl ${padding} ${
        onClick ? 'cursor-pointer hover:border-lf-accent/50 transition-colors' : ''
      } ${className}`}
    >
      ${children}
    </div>
  `;
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'bg-lf-soft text-lf-muted border-lf-border',
    accent: 'bg-lf-soft text-lf-accent border-lf-accent/20',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
  };
  return html`
    <span
      className=${`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border ${
        tones[tone] || tones.neutral
      } ${className}`}
    >
      ${children}
    </span>
  `;
}

export function ProgressBar({ value = 0, className = '', height = 'h-2' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return html`
    <div className=${`w-full bg-lf-soft rounded-full overflow-hidden border border-lf-border/60 ${height} ${className}`}>
      <div
        className="bg-lf-accent h-full transition-all duration-300"
        style=${{ width: `${clamped}%` }}
      />
    </div>
  `;
}

export function StatTile({ label, value, helper, className = '' }) {
  return html`
    <${Card} padding="p-4" className=${className}>
      <div className="text-xs font-medium text-lf-muted uppercase tracking-wide">${label}</div>
      <div className="mt-1.5 text-2xl font-semibold text-lf-text tracking-tight">${value}</div>
      ${helper && html`<div className="mt-1 text-xs text-lf-muted">${helper}</div>`}
    <//>
  `;
}

export function Tabs({ tabs, active, onChange }) {
  return html`
    <div className="flex items-center gap-1 border-b border-lf-border overflow-x-auto">
      ${tabs.map(
        (t) => html`
          <button
            key=${t.id}
            type="button"
            onClick=${() => onChange(t.id)}
            className=${`px-3.5 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
              active === t.id
                ? 'border-lf-accent text-lf-text'
                : 'border-transparent text-lf-muted hover:text-lf-text'
            }`}
          >
            ${t.label}
          </button>
        `
      )}
    </div>
  `;
}

export function Modal({ open, title, onClose, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return html`
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className=${`bg-lf-surface border border-lf-border rounded-xl w-full ${maxWidth} p-6 shadow-sm`}>
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-lf-border">
          <h3 className="text-base font-semibold text-lf-text">${title}</h3>
          <button
            type="button"
            onClick=${onClose}
            aria-label="Close modal"
            className="text-lf-muted hover:text-lf-text text-sm px-2 py-1 rounded-md hover:bg-lf-soft"
          >
            ✕
          </button>
        </div>
        <div className="mt-4">${children}</div>
      </div>
    </div>
  `;
}

export function EmptyState({ title, description, actionLabel, onAction }) {
  return html`
    <${Card} className="text-center py-12 px-6">
      <div className="mx-auto w-10 h-10 rounded-lg bg-lf-soft border border-lf-border flex items-center justify-center text-lf-accent text-sm font-semibold mb-3">
        LF
      </div>
      <h3 className="text-base font-semibold text-lf-text">${title}</h3>
      <p className="mt-1.5 text-sm text-lf-muted max-w-md mx-auto">${description}</p>
      ${actionLabel &&
      onAction &&
      html`
        <div className="mt-5">
          <${Button} onClick=${onAction}>${actionLabel}<//>
        </div>
      `}
    <//>
  `;
}

export function LoadingSkeleton({ rows = 3 }) {
  return html`
    <div className="space-y-3 animate-pulse">
      ${Array.from({ length: rows }).map(
        (_, i) => html`
          <div key=${i} className="h-16 bg-lf-surface border border-lf-border rounded-xl p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-lf-soft" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 bg-lf-soft rounded w-1/3" />
              <div className="h-2.5 bg-lf-soft rounded w-2/3" />
            </div>
          </div>
        `
      )}
    </div>
  `;
}

export function ActivityBarChart({ data = [], height = 140 }) {
  const maxVal = Math.max(10, ...data.map((d) => Number(d.minutes) || 0));
  return html`
    <div className="w-full">
      <div className="flex items-end gap-2" style=${{ height: `${height}px` }}>
        ${data.map((d, idx) => {
          const pct = Math.max(4, Math.round(((Number(d.minutes) || 0) / maxVal) * 100));
          return html`
            <div key=${idx} className="flex-1 flex flex-col items-center justify-end h-full group">
              <div className="text-[11px] text-lf-muted opacity-0 group-hover:opacity-100 transition-opacity mb-1">
                ${d.minutes}m
              </div>
              <div
                className="w-full max-w-[28px] rounded-t-md bg-lf-accent/85 hover:bg-lf-accent transition-all"
                style=${{ height: `${pct}%` }}
                title=${`${d.label}: ${d.minutes} min`}
              />
            </div>
          `;
        })}
      </div>
      <div className="flex items-center gap-2 mt-2 border-t border-lf-border pt-2">
        ${data.map(
          (d, idx) => html`
            <div key=${idx} className="flex-1 text-center text-[11px] text-lf-muted truncate">
              ${d.label}
            </div>
          `
        )}
      </div>
    </div>
  `;
}

export function ToastBanner({ toast, onDismiss }) {
  if (!toast) return null;
  const tones = {
    info: 'bg-lf-surface border-lf-border text-lf-text',
    success: 'bg-lf-surface border-emerald-300 text-emerald-900',
    error: 'bg-lf-surface border-red-300 text-red-800',
  };
  return html`
    <div
      className=${`fixed bottom-5 right-5 z-50 max-w-sm border rounded-xl px-4 py-3 shadow-sm flex items-center justify-between gap-3 text-sm ${
        tones[toast.type] || tones.info
      }`}
    >
      <span>${toast.message}</span>
      <button type="button" onClick=${onDismiss} className="text-xs text-lf-muted hover:text-lf-text">
        ✕
      </button>
    </div>
  `;
}
