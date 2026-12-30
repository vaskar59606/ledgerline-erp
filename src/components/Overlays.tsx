import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useApp, type RouteParams } from '../store';
import type { RouteId } from '../core/types';
import { accName } from '../core/engine';
import { evalCalculator, inr } from '../core/utils';

interface CmdItem { label: string; kind: string; route: RouteId; params?: RouteParams }

const STATIC_CMDS: CmdItem[] = [
  { label: 'Command Hub (Tree Navigator)', kind: 'Home', route: 'hub' },
  { label: 'Dashboard', kind: 'View', route: 'dash' },
  { label: 'Daybook', kind: 'View', route: 'day' },
  { label: 'Sales Invoices', kind: 'View', route: 'inv' },
  { label: 'Purchase Bills', kind: 'View', route: 'bills' },
  { label: 'Credit Notes', kind: 'View', route: 'cn' },
  { label: 'Debit Notes', kind: 'View', route: 'dn' },
  { label: 'Journal Entries', kind: 'View', route: 'jv' },
  { label: 'Receivables Ageing', kind: 'Report', route: 'out-rec' },
  { label: 'Payables Ageing', kind: 'Report', route: 'out-pay' },
  { label: 'Customers', kind: 'Master', route: 'cust' },
  { label: 'Vendors', kind: 'Master', route: 'vend' },
  { label: 'Purchase Orders / Quotes', kind: 'View', route: 'orders' },
  { label: 'New Purchase Order', kind: 'Create', route: 'order-new', params: { orderKind: 'PO' } },
  { label: 'New Quotation', kind: 'Create', route: 'order-new', params: { orderKind: 'Quotation' } },
  { label: 'Chart of Accounts', kind: 'Master', route: 'coa' },
  { label: 'Bank Reconciliation (BRS)', kind: 'Banking', route: 'brs' },
  { label: 'Stock Summary & Godowns', kind: 'Inventory', route: 'stock' },
  { label: 'Items Master', kind: 'Master', route: 'items' },
  { label: 'Trial Balance', kind: 'Report', route: 'tb' },
  { label: 'Profit & Loss Account', kind: 'Report', route: 'pl' },
  { label: 'Balance Sheet', kind: 'Report', route: 'bs' },
  { label: 'Ratio Analysis & Cash Flow', kind: 'Report', route: 'ratios' },
  { label: 'GST Summary (GSTR-1 / 3B / JSON)', kind: 'Tax', route: 'gst' },
  { label: 'TDS Register', kind: 'Tax', route: 'tds' },
  { label: 'Payroll', kind: 'HR', route: 'pay' },
  { label: 'Audit Trail', kind: 'Admin', route: 'audit' },
  { label: 'Companies & FY Rollover', kind: 'Admin', route: 'companies' },
  { label: 'Settings & Backups', kind: 'Admin', route: 'settings' },
  { label: 'Appearance & Theme Settings', kind: 'Settings', route: 'settings', params: { settingsTab: 'appearance' } },
  { label: 'New Sales Invoice (F8)', kind: 'Voucher', route: 'vch', params: { vchType: 'Sales' } },
  { label: 'New Purchase Bill (F9)', kind: 'Voucher', route: 'vch', params: { vchType: 'Purchase' } },
  { label: 'New Receipt (F6)', kind: 'Voucher', route: 'vch', params: { vchType: 'Receipt' } },
  { label: 'New Payment (F5)', kind: 'Voucher', route: 'vch', params: { vchType: 'Payment' } },
  { label: 'New Contra (F4)', kind: 'Voucher', route: 'vch', params: { vchType: 'Contra' } },
  { label: 'New Journal (F7)', kind: 'Voucher', route: 'vch', params: { vchType: 'Journal' } },
  { label: 'New Credit Note (Ctrl+F8)', kind: 'Voucher', route: 'vch', params: { vchType: 'Credit Note' } },
  { label: 'New Debit Note (Ctrl+F9)', kind: 'Voucher', route: 'vch', params: { vchType: 'Debit Note' } },
];

export function CommandPalette() {
  const { searchOpen, setSearchOpen, data, navigate } = useApp();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) { setQ(''); setSel(0); setTimeout(() => inputRef.current?.focus(), 20); }
  }, [searchOpen]);

  const hits = useMemo(() => {
    const query = q.trim().toLowerCase();
    const dynamic: CmdItem[] = [
      ...data.acc.map((a) => ({ label: `Ledger: ${a.name} (${a.code})`, kind: a.group, route: 'ledger' as RouteId, params: { ledgerCode: a.code } })),
      ...data.items.map((i) => ({ label: `Stock: ${i.name}`, kind: 'Item', route: 'stock' as RouteId, params: { itemName: i.name } })),
      ...data.vch.slice(0, 60).map((v) => ({ label: `Voucher: ${v.no} — ${v.type} (${accName(data, v.party) || v.narr})`, kind: 'Edit', route: 'vch' as RouteId, params: { editNo: v.no } })),
    ];
    return [...STATIC_CMDS, ...dynamic].filter((c) => !query || c.label.toLowerCase().includes(query)).slice(0, 32);
  }, [q, data]);

  if (!searchOpen) return null;

  const run = (c?: CmdItem) => {
    if (!c) return;
    setSearchOpen(false);
    navigate(c.route, c.params);
  };

  return (
    <div className="ov" onMouseDown={(e) => { if (e.target === e.currentTarget) setSearchOpen(false); }}>
      <div className="modal" style={{ width: 'min(580px, 100%)' }} role="dialog" aria-modal="true" aria-label="Go to">
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }}>
          <input
            ref={inputRef}
            className="in"
            value={q}
            placeholder="Go to: P&L, balance sheet, GST, ageing, BRS, TDS, ledger, voucher…"
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, Math.max(hits.length - 1, 0))); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              else if (e.key === 'Enter') run(hits[sel]);
              else if (e.key === 'Escape') setSearchOpen(false);
            }}
          />
        </div>
        <div className="res">
          {hits.length ? hits.map((c, i) => (
            <button key={`${c.label}-${i}`} className={i === sel ? 'sel' : ''} onClick={() => run(c)}>
              <span>{c.label}</span>
              <small className="muted">{c.kind}</small>
            </button>
          )) : <div className="muted" style={{ padding: '14px 16px' }}>No match found.</div>}
        </div>
      </div>
    </div>
  );
}

export function CalculatorBar() {
  const { calcOpen, setCalcOpen } = useApp();
  const [expr, setExpr] = useState('');
  const [out, setOut] = useState('= ₹0.00');
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => { if (calcOpen) setTimeout(() => ref.current?.focus(), 20); }, [calcOpen]);
  if (!calcOpen) return null;

  return (
    <div className="calc-bar" aria-label="Calculator">
      <strong style={{ fontSize: 12 }}>Calculator <kbd style={{ background: '#1e293b', borderColor: '#475569', color: '#94a3b8' }}>Ctrl N</kbd></strong>
      <input
        ref={ref}
        value={expr}
        onChange={(e) => setExpr(e.target.value)}
        placeholder="e.g. (12500 * 1.18) - 450 — press Enter"
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const v = evalCalculator(expr);
            setOut(Number.isNaN(v) ? 'Invalid expr' : '= ' + inr(v));
          } else if (e.key === 'Escape') setCalcOpen(false);
        }}
      />
      <span className="calc-out">{out}</span>
      <button className="btn sm" style={{ background: '#334155', borderColor: '#475569', color: '#fff' }} onClick={() => setCalcOpen(false)}><X size={13} /></button>
    </div>
  );
}

export function PeriodModal() {
  const { periodModalOpen, setPeriodModalOpen, period, setPeriodMode } = useApp();
  const [from, setFrom] = useState(period.from);
  const [to, setTo] = useState(period.to);

  useEffect(() => { if (periodModalOpen) { setFrom(period.from); setTo(period.to); } }, [periodModalOpen, period.from, period.to]);
  if (!periodModalOpen) return null;

  return (
    <div className="ov" onMouseDown={(e) => { if (e.target === e.currentTarget) setPeriodModalOpen(false); }}>
      <div className="modal" style={{ width: 'min(420px, 100%)' }} role="dialog" aria-modal="true">
        <div className="mh">
          <h2>Change period <kbd>Alt F2</kbd></h2>
          <button className="btn sm" onClick={() => setPeriodModalOpen(false)}>Esc</button>
        </div>
        <div className="row">
          <div className="fld"><label>From Date</label><input type="date" className="in" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="fld"><label>To Date</label><input type="date" className="in" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
        <div className="mf">
          <button className="btn" onClick={() => { setPeriodMode('FY'); setPeriodModalOpen(false); }}>Full FY</button>
          <button className="btn pri" onClick={() => { setPeriodMode('CUSTOM', from, to); setPeriodModalOpen(false); }}>Apply Period</button>
        </div>
      </div>
    </div>
  );
}

export function ShortcutsModal() {
  const { helpOpen, setHelpOpen } = useApp();
  if (!helpOpen) return null;
  const rows: [string, string][] = [
    ['Ctrl K / Alt G', 'Search / Go To (pages, ledgers, items, vouchers)'],
    ['F4', 'Contra voucher'],
    ['F5', 'Payment voucher'],
    ['F6', 'Receipt voucher'],
    ['F7', 'Journal voucher'],
    ['F8', 'Sales invoice voucher'],
    ['F9', 'Purchase bill voucher'],
    ['Ctrl F8', 'Credit Note (Sales Return)'],
    ['Ctrl F9', 'Debit Note (Purchase Return)'],
    ['Alt D', 'Delete voucher (inside Voucher Entry only)'],
    ['↑/↓, Enter, →', 'Navigate & open items inside Command Hub tree'],
    ['← / Backspace / Esc', 'Go up one level inside Command Hub tree'],
    ['Underlined letter', 'Jump directly to matching item in Command Hub'],
    ['Alt F2', 'Change accounting period'],
    ['Ctrl N', 'Toggle Calculator bar'],
    ['Esc', 'Close overlay / go back'],
    ['F1 / ?', 'Show this shortcut guide'],
  ];
  return (
    <div className="ov" onMouseDown={(e) => { if (e.target === e.currentTarget) setHelpOpen(false); }}>
      <div className="modal" style={{ width: 'min(540px, 100%)' }} role="dialog" aria-modal="true">
        <div className="mh"><h2>Keyboard Shortcuts</h2><button className="btn sm" onClick={() => setHelpOpen(false)}>Esc</button></div>
        <div className="sc-grid">
          {rows.map(([k, desc]) => (
            <div key={k} style={{ display: 'contents' }}><kbd>{k}</kbd><span>{desc}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
