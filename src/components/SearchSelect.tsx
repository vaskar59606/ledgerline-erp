import { useEffect, useMemo, useRef, useState } from 'react';

export interface ComboOption {
  value: string;
  label: string;
  hint?: string;
}

interface Props {
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function SearchSelect({
  options, value, onChange, placeholder = 'Type to search…', disabled = false, className = '',
}: Props) {
  const selected = options.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 60);
    return options
      .filter((o) => o.label.toLowerCase().includes(q) || (o.hint || '').toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
      .slice(0, 60);
  }, [options, query]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="combo" ref={wrapRef}>
      <input
        className={`in ${className}`}
        disabled={disabled}
        placeholder={placeholder}
        value={open ? query : selected?.label || ''}
        onFocus={() => { if (!disabled) { setOpen(true); setQuery(''); setIdx(0); } }}
        onChange={(e) => { setQuery(e.target.value); setIdx(0); if (!open) setOpen(true); }}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) { setOpen(true); return; }
          if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0))); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter' && open && filtered[idx]) { e.preventDefault(); e.stopPropagation(); pick(filtered[idx].value); }
          else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setQuery(''); }
        }}
      />
      {open && !disabled && (
        <div className="combo-list" role="listbox">
          {filtered.length ? filtered.map((o, i) => (
            <button
              key={o.value}
              type="button"
              className={`combo-item ${i === idx ? 'active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); pick(o.value); }}
            >
              <span>{o.label}</span>
              {o.hint && <span className="muted" style={{ fontSize: 11 }}>{o.hint}</span>}
            </button>
          )) : (
            <div className="muted" style={{ padding: '7px 10px', fontSize: 12 }}>No matches</div>
          )}
        </div>
      )}
    </div>
  );
}
