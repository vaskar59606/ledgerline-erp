import type { PeriodFilter, PeriodMode } from './types';

export const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

export const todayISO = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const inr = (n: number): string =>
  '₹' + r2(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const inr0 = (n: number): string =>
  '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export const drCr = (b: number, zero = '₹0.00'): string =>
  Math.abs(b) < 0.005 ? zero : `${inr(Math.abs(b))} ${b > 0 ? 'Dr' : 'Cr'}`;

export const fmtDate = (d?: string): string => {
  if (!d) return '';
  const p = d.split('-');
  return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : d;
};

export const addDays = (d: string, n: number): string => {
  const t = new Date(`${d}T00:00:00`);
  t.setDate(t.getDate() + (Number(n) || 0));
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const daysBetween = (a: string, b: string): number =>
  Math.floor((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86400000);

export const inRange = (d: string, from: string, to: string): boolean =>
  (!from || d >= from) && (!to || d <= to);

export const fyBounds = (fyStr?: string): { from: string; to: string; label: string; startYear: number } => {
  const m = String(fyStr || '').match(/^(\d{4})-/);
  const now = new Date();
  const y = m ? Number(m[1]) : now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    startYear: y,
    from: `${y}-04-01`,
    to: `${y + 1}-03-31`,
    label: `${y}-${String(y + 1).slice(2)}`,
  };
};

export const buildPeriod = (mode: PeriodMode, fy: string, customFrom = '', customTo = ''): PeriodFilter => {
  const t = todayISO();
  const fb = fyBounds(fy);
  if (mode === 'FY') return { mode, from: fb.from, to: fb.to };
  if (mode === 'ALL') return { mode, from: '', to: '' };
  if (mode === 'M') {
    const y = Number(t.slice(0, 4));
    const m = Number(t.slice(5, 7));
    const last = new Date(y, m, 0).getDate();
    return { mode, from: `${t.slice(0, 7)}-01`, to: `${t.slice(0, 7)}-${String(last).padStart(2, '0')}` };
  }
  if (mode === 'Q') {
    const y = Number(t.slice(0, 4));
    const m = Number(t.slice(5, 7));
    const qs = Math.floor((m - 1) / 3) * 3 + 1;
    const qe = qs + 2;
    const last = new Date(y, qe, 0).getDate();
    return {
      mode,
      from: `${y}-${String(qs).padStart(2, '0')}-01`,
      to: `${y}-${String(qe).padStart(2, '0')}-${String(last).padStart(2, '0')}`,
    };
  }
  return { mode: 'CUSTOM', from: customFrom, to: customTo };
};

export const uid = (prefix = 'id'): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/** Safe CSV cell quoting with formula-injection protection */
export const csvCell = (v: unknown): string => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

export const downloadFile = (name: string, content: string, mime = 'text/plain;charset=utf-8'): void => {
  const payload = mime.startsWith('text/csv') && !content.startsWith('\uFEFF') ? `\uFEFF${content}` : content;
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([payload], { type: mime }));
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

/** Parse a single RFC-4180 CSV line cleanly (supports quoted commas & escaped quotes) */
export function parseCsvRow(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

/** Parse numbers from CSV/XML fields that may contain commas, currency symbols, or spaces */
export function parseCsvNumber(raw: unknown): number {
  const cleaned = String(raw ?? '').replace(/[₹$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** Normalize DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD dates to ISO YYYY-MM-DD */
export function normalizeDateToISO(raw: string): string {
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const ymdSlash = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (ymdSlash) return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, '0')}-${ymdSlash[3].padStart(2, '0')}`;
  return '';
}

/** Print an active modal document cleanly and keep print styles active until afterprint fires */
export function printModalDoc(isPos = false): void {
  const classes = isPos ? ['printing-doc', 'printing-pos'] : ['printing-doc'];
  document.body.classList.add(...classes);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('printing-doc', 'printing-pos');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  // Ensure layout settles before opening print/PDF dialog; keep fallback for webviews without afterprint
  requestAnimationFrame(() => {
    window.print();
    window.setTimeout(cleanup, 60000);
  });
}

export const xmlEsc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c] || c)
  );

/** Convert INR amount to words using Indian numbering (Crore / Lakh / Thousand) */
export function numToWordsINR(amount: number): string {
  const num = r2(Math.abs(Number(amount) || 0));
  const whole = Math.floor(num);
  const paise = Math.round((num - whole) * 100);
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const w2 = (n: number) => (n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : ''));
  const w3 = (n: number) => (n >= 100 ? a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + w2(n % 100);
  const conv = (n: number): string => {
    if (!n) return 'Zero';
    let s = '';
    if (n >= 10000000) { s += conv(Math.floor(n / 10000000)) + ' Crore '; n %= 10000000; }
    if (n >= 100000) { s += w2(Math.floor(n / 100000)) + ' Lakh '; n %= 100000; }
    if (n >= 1000) { s += w2(Math.floor(n / 1000)) + ' Thousand '; n %= 1000; }
    if (n > 0) s += w3(n);
    return s.trim();
  };
  return `Rupees ${conv(whole)}${paise ? ` and ${w2(paise)} Paise` : ''} Only`;
}

/** Safe arithmetic evaluator for Tally-style Ctrl+N calculator bar */
export function evalCalculator(expr: string): number {
  const sanitized = String(expr).replace(/[^0-9+\-*/().%\s]/g, '');
  if (!sanitized.trim()) return 0;
  try {
    const normalized = sanitized.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${normalized});`)() as number;
    return Number.isFinite(val) ? r2(val) : NaN;
  } catch {
    return NaN;
  }
}

export const isServiceItem = (hsn?: string): boolean => /^99/.test(String(hsn || '').trim());

/** Validate 15-character Indian GSTIN format (lenient warning check) */
export const isValidGSTIN = (g?: string): boolean =>
  !g || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g.trim().toUpperCase());
