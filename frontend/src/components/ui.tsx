import { useEffect, useId, useRef, type ReactNode } from 'react';
import {
  AlertOctagon, AlertTriangle, CheckCircle2, CircleDashed, Gauge, HelpCircle, Info, Sparkles, X,
} from 'lucide-react';
import type { LoadBand } from '../engine/workload';
import { BAND_LABEL } from '../engine/workload';
import { useCareNow } from '../store/useCareNow';

export type Tone = 'green' | 'blue' | 'amber' | 'orange' | 'red' | 'grey' | 'teal' | 'uncertain' | LoadBand;

const TONE_ICON: Partial<Record<Tone, ReactNode>> = {
  green: <CheckCircle2 size={14} aria-hidden />,
  normal: <CheckCircle2 size={14} aria-hidden />,
  blue: <Info size={14} aria-hidden />,
  moderate: <Gauge size={14} aria-hidden />,
  amber: <AlertTriangle size={14} aria-hidden />,
  elevated: <AlertTriangle size={14} aria-hidden />,
  orange: <AlertTriangle size={14} aria-hidden />,
  high: <AlertTriangle size={14} aria-hidden />,
  red: <AlertOctagon size={14} aria-hidden />,
  critical: <AlertOctagon size={14} aria-hidden />,
  teal: <Sparkles size={14} aria-hidden />,
  uncertain: <HelpCircle size={14} aria-hidden />,
  grey: <CircleDashed size={14} aria-hidden />,
};

export function Tag({ tone, children, icon = true, title }: { tone: Tone; children: ReactNode; icon?: boolean; title?: string }) {
  return (
    <span className={`tag tone-${tone}`} title={title}>
      {icon && TONE_ICON[tone]}
      {children}
    </span>
  );
}

export function BandTag({ band, percent }: { band: LoadBand; percent?: number }) {
  return (
    <Tag tone={band}>
      {BAND_LABEL[band]}
      {percent !== undefined && <span className="num">· {percent}%</span>}
    </Tag>
  );
}

export function LoadMeter({ percent, band, label }: { percent: number; band: LoadBand; label: string }) {
  const width = Math.min(percent, 150) / 1.5;
  return (
    <div className="meter" role="meter" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={150} aria-label={label}>
      <div className={`meter-fill fill-${band}`} style={{ width: `${width}%` }} />
      <div className="meter-cap" style={{ left: `${100 / 1.5}%` }} title="100% = prototype capacity" />
    </div>
  );
}

export function Panel({ title, actions, children, flush, className = '', id }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string; id?: string }) {
  return (
    <section className={`panel ${className}`} id={id}>
      {(title || actions) && (
        <header className="panel-head">
          {typeof title === 'string' ? <h2>{title}</h2> : title}
          {actions && <div className="row wrap">{actions}</div>}
        </header>
      )}
      <div className={`panel-body ${flush ? 'flush' : ''}`}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <p style={{ fontWeight: 600, color: 'var(--text)' }}>{title}</p>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Notice({ tone, children }: { tone: 'amber' | 'blue' | 'red' | 'teal' | 'green' | 'grey'; children: ReactNode }) {
  return (
    <div className={`notice tone-${tone}`} role={tone === 'red' ? 'alert' : 'status'}>
      {TONE_ICON[tone]}
      <div>{children}</div>
    </div>
  );
}

/** Marks CareNow-generated (derived) content so it is never confused with recorded data. */
export function SuggestionMark({ label = 'CareNow-generated · review before use' }: { label?: string }) {
  return (
    <span className="suggest-mark">
      <Sparkles size={13} aria-hidden />
      {label}
    </span>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} style={wide ? { width: 'min(760px, 100%)' } : undefined}>
        <div className="modal-head row spread">
          <h2 id={titleId} style={{ fontSize: 'var(--fs-lg)' }}>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel, danger }: { title: string; body: ReactNode; confirmLabel: string; onConfirm: () => void; onCancel: () => void; danger?: boolean }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>{confirmLabel}</button>
        </>
      }
    >
      <div className="stack small">{body}</div>
    </Modal>
  );
}

export function Toasts() {
  const toasts = useCareNow((s) => s.toasts);
  const dismiss = useCareNow((s) => s.dismissToast);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          <div className="grow">{t.text}</div>
          <button className="btn btn-ghost btn-sm" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" style={{ minHeight: 24, padding: 0 }}>
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function SyntheticBanner() {
  return (
    <div className="synthetic-banner" role="note">
      Prototype · all patients, staff and results are synthetic · not for clinical use
    </div>
  );
}
