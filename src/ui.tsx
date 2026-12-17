import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';

// ---------- enums (from server, spec 6) ----------
export interface EnumOpt { value: string; label: string; [k: string]: any }
export type Enums = Record<string, EnumOpt[]>;
const EnumCtx = createContext<{ enums: Enums; today: string; rulesVersion: number }>({ enums: {}, today: '', rulesVersion: 0 });
export const useEnums = () => useContext(EnumCtx);
export const EnumProvider = ({ children }: { children: React.ReactNode }) => {
  const q = useQuery({ queryKey: ['enums'], queryFn: () => apiFetch('/api/crm/v1/meta/enums'), staleTime: 5 * 60 * 1000 });
  const enums: Enums = q.data?.meta?.enums || {};
  return <EnumCtx.Provider value={{ enums, today: q.data?.meta?.today || '', rulesVersion: q.data?.meta?.country_rules_version || 0 }}>{children}</EnumCtx.Provider>;
};
export const enumLabel = (enums: Enums, key: string, value: any, fallback?: string) => {
  if (value === null || value === undefined || value === '') return fallback ?? '—';
  return enums[key]?.find(e => e.value === value)?.label || String(value);
};
export const enumOpt = (enums: Enums, key: string, value: string) => enums[key]?.find(e => e.value === value);

// ---------- formatting (spec 5.2) ----------
export const fmtNum = (n: any) => { const v = Number(n ?? 0); return v.toLocaleString('en-US').replace(/,/g, ' '); };
export const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); if (!m) return d;
  return `${m[3]}.${m[2]}.${m[1]}`;
};
export const fmtDateWeekday = (d?: string | null) => {
  if (!d) return '—'; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); if (!m) return d;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()];
  return `${wd} ${fmtDate(d)}`;
};
export const fmtDateTime = (iso?: string | null) => {
  if (!iso) return '—'; const dt = new Date(iso); if (isNaN(dt.getTime())) return iso;
  return `${fmtDate(dt.toISOString().slice(0, 10))} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
};
export const fmtDateShort = (d?: string | null) => {
  if (!d) return '—'; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); if (!m) return fmtDate(d);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(m[3])} ${names[Number(m[2]) - 1]}`;
};
export function relTime(iso?: string | null, todayStr?: string): string {
  if (!iso) return 'Never';
  const dt = new Date(iso); if (isNaN(dt.getTime())) return iso;
  const now = todayStr ? new Date(todayStr + 'T12:00:00') : new Date();
  const days = Math.floor((now.getTime() - dt.getTime()) / 86400000);
  if (days <= 0) return 'Today'; if (days === 1) return 'Yesterday'; if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30); return months === 1 ? '1 month ago' : `${months} months ago`;
}
export const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (dateStr: string, n: number) => { const d = new Date(dateStr + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addMonths = (dateStr: string, n: number) => { const d = new Date(dateStr + 'T12:00:00'); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const initials = (name?: string) => (name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

// ---------- toasts ----------
export interface Toast { id: number; kind: 'ok' | 'err' | 'info'; text: string; detail?: string }
export function toast(kind: Toast['kind'], text: string, detail?: string) {
  window.dispatchEvent(new CustomEvent('crm-toast', { detail: { kind, text, detail } }));
}
export const Toasts = () => {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const fn = (e: any) => {
      const id = Date.now() + Math.random(); const t: Toast = { id, ...e.detail };
      setItems(prev => [...prev.slice(-3), t]); setTimeout(() => setItems(prev => prev.filter(x => x.id !== id)), 5200);
    };
    window.addEventListener('crm-toast', fn); return () => window.removeEventListener('crm-toast', fn);
  }, []);
  return <div className="toasts">{items.map(t => <div key={t.id} className={`toast toast-${t.kind}`} role="status"><strong>{t.text}</strong>{t.detail && <span>{t.detail}</span>}</div>)}</div>;
};
export const errText = (e: any) => e?.message || 'Something went wrong. Try again.';

// ---------- primitives ----------
export const Avatar = ({ name, size = 34 }: { name?: string; size?: number }) => (
  <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>{initials(name)}</span>
);
const AV_COLORS = ['#164779', '#8A6436', '#22663A', '#5B4B8A', '#A3322A', '#2A6B7A'];
export const Pill = ({ tone = 'grey', children, title }: { tone?: string; children: React.ReactNode; title?: string }) => (
  <span className={`pill pill-${tone}`} title={title}>{children}</span>
);
export const statusTone = (status?: string) => {
  if (!status) return 'grey';
  if (['client', 'past_client', 'interested'].includes(status)) return 'ok';
  if (['failed', 'negotiations_failed', 'not_interested', 'offer_rejected'].includes(status)) return 'red';
  if (['postponed'].includes(status)) return 'gold';
  return 'blue';
};
export const stepTone = (state?: string) => state === 'overdue' ? 'red' : state === 'today' ? 'gold' : state === 'planned' ? 'ok' : 'grey';

export function Modal({ open, onClose, title, subtitle, children, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; subtitle?: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={ref}>
        <div className="modal-head">
          <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export const Field = ({ label, error, hint, children, required }: { label: string; error?: string; hint?: string; children: React.ReactNode; required?: boolean }) => (
  <label className="field">
    <span className="field-label">{label}{required && <span className="req"> *</span>}</span>
    {children}
    {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
  </label>
);

export const Spinner = () => <span className="spinner" aria-label="Loading" />;
export const Skeleton = ({ lines = 4 }: { lines?: number }) => (
  <div className="skeleton-wrap" aria-busy="true">{Array.from({ length: lines }).map((_, i) => <div key={i} className="skeleton" style={{ width: `${92 - i * 7}%` }} />)}</div>
);
export const Empty = ({ title, action }: { title: string; action?: React.ReactNode }) => (
  <div className="empty"><p>{title}</p>{action}</div>
);
export const ErrorPanel = ({ error, onRetry }: { error: any; onRetry?: () => void }) => (
  <div className="error-panel" role="alert">
    <div><strong>Couldn’t load this.</strong><span>{errText(error)}</span></div>
    {onRetry && <button type="button" className="btn btn-ghost" onClick={onRetry}>Try again</button>}
  </div>
);
/** Light/dark toggle — persisted, defaults to the OS preference (Mission Control dark by design). */
export const ThemeToggle = ({ iconOnly }: { iconOnly?: boolean }) => {
  const [theme, setTheme] = useState<string>(() => {
    try { return document.body.dataset.theme || localStorage.getItem('scg_theme') || (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'); } catch { return 'dark'; }
  });
  useEffect(() => {
    document.body.dataset.theme = theme;
    try { localStorage.setItem('scg_theme', theme); } catch { /* private mode */ }
  }, [theme]);
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTheme(next)} title={`Switch to ${next} theme`} aria-label={`Switch to ${next} theme`}>
      {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}{!iconOnly && (theme === 'dark' ? 'Light' : 'Dark')}
    </button>
  );
};

export const Logo = ({ compact }: { compact?: boolean }) => (
  <span className="logo"><span className="logo-mark"><span className="logo-dot" /></span>{!compact && <span className="logo-text">SCG <b>CRM</b></span>}</span>
);

/** Animated number (counts up when value changes) — physics-feel micro-motion. */
export const CountUp = ({ value }: { value: number }) => {
  const [display, setDisplay] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current; const to = Number(value) || 0; prev.current = to;
    if (from === to) { setDisplay(to); return; }
    const start = performance.now(); const dur = 650; let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur); const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmtNum(display)}</>;
};

// -----------------------------------------------------------------
// 5️⃣  BENTO ITEM – physics‑feel micro‑motion component
// -----------------------------------------------------------------
export const BentoItem = ({
  title,
  value,
  subtitle,
  tone = "ok",
  Icon,
}: {
  title: string;
  value: number;
  subtitle?: string;
  tone?: string;
  Icon: React.ReactNode;
}) => (
  <div className={`bento-item bento-${tone}`}>
    <span className="bento-num">{value}</span>
    <h3>{title}</h3>
    {subtitle && <p>{subtitle}</p>}
    <Icon size={16} />
  </div>
);


export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
export function downloadCSV(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 800);
}
export const csvEscape = (v: any) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
