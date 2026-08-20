import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toIso(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseIso(value: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

function formatDisplay(value: string) {
  const date = parseIso(value);
  if (!date) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function startOfCalendar(year: number, month: number) {
  const first = new Date(year, month, 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  first.setDate(1 - mondayOffset);
  return first;
}

type DateFieldProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
  placeholder?: string;
  tone?: 'default' | 'danger';
};

export function DateField({
  value,
  onChange,
  disabled,
  className = '',
  size = 'md',
  placeholder = 'Select date',
  tone = 'default',
}: DateFieldProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selected = parseIso(value);
  const [cursor, setCursor] = useState(() => selected || new Date());
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (open) setCursor(selected || new Date());
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const width = 300;
      const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
      const below = r.bottom + 8;
      const top = below + 340 > window.innerHeight ? Math.max(8, r.top - 348) : below;
      setPos({ top, left });
    };
    place();
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cells = useMemo(() => {
    const start = startOfCalendar(cursor.getFullYear(), cursor.getMonth());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const todayIso = toIso(new Date());
  const compact = size === 'sm';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`date-field-trigger ${compact ? 'date-field-trigger-sm' : ''} ${tone === 'danger' ? 'date-field-trigger-danger' : ''} ${className}`.trim()}
      >
        <CalendarDays className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span className={value ? 'date-field-value' : 'date-field-placeholder'}>
          {value ? formatDisplay(value) : placeholder}
        </span>
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            className="date-calendar"
            style={{ top: pos.top, left: pos.left }}
            role="dialog"
            aria-label="Choose date"
          >
            <div className="date-calendar-head">
              <button type="button" className="date-calendar-nav" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="date-calendar-title">
                {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
              </div>
              <button type="button" className="date-calendar-nav" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="date-calendar-weekdays">
              {WEEKDAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="date-calendar-grid">
              {cells.map((d) => {
                const iso = toIso(d);
                const inMonth = d.getMonth() === cursor.getMonth();
                const isToday = iso === todayIso;
                const isSelected = iso === value;
                return (
                  <button
                    key={iso + String(inMonth)}
                    type="button"
                    className={[
                      'date-calendar-day',
                      inMonth ? '' : 'is-muted',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : '',
                    ].join(' ')}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="date-calendar-foot">
              <button
                type="button"
                onClick={() => {
                  onChange(todayIso);
                  setOpen(false);
                }}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                Clear
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
