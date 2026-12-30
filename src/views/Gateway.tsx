import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp, type RouteParams } from '../store';
import type { RouteId } from '../core/types';
import { balanceSheet, gstSummary, outstandingAgeing, stockSummary, trialBalance } from '../core/engine';
import { fmtDate, inr0, todayISO } from '../core/utils';

type GatewayNode =
  | { kind: 'section'; label: string }
  | {
      kind: 'leaf';
      label: string;
      /** Single-letter Tally hotkey (case-insensitive) */
      hotkey: string;
      hint?: string;
      route: RouteId;
      params?: RouteParams;
    }
  | {
      kind: 'menu';
      label: string;
      hotkey: string;
      title: string;
      children: GatewayNode[];
    };

const GATEWAY_TREE: GatewayNode[] = [
  { kind: 'section', label: 'Masters' },
  {
    kind: 'menu',
    label: 'Create',
    hotkey: 'C',
    title: 'List of Masters (Create)',
    children: [
      { kind: 'section', label: 'Accounting Masters' },
      { kind: 'leaf', label: 'Ledger', hotkey: 'L', route: 'settings', params: { settingsTab: 'led' } },
      { kind: 'leaf', label: 'Customer (Debtor)', hotkey: 'C', route: 'cust' },
      { kind: 'leaf', label: 'Vendor (Creditor)', hotkey: 'V', route: 'vend' },
      { kind: 'section', label: 'Inventory Masters' },
      { kind: 'leaf', label: 'Stock Item', hotkey: 'I', route: 'items' },
      { kind: 'leaf', label: 'Godown / Warehouse', hotkey: 'G', route: 'settings', params: { settingsTab: 'godowns' } },
      { kind: 'section', label: 'Orders & HR' },
      { kind: 'leaf', label: 'Purchase Order', hotkey: 'P', route: 'order-new', params: { orderKind: 'PO' } },
      { kind: 'leaf', label: 'Quotation', hotkey: 'Q', route: 'order-new', params: { orderKind: 'Quotation' } },
      { kind: 'leaf', label: 'Employee', hotkey: 'E', route: 'settings', params: { settingsTab: 'emp' } },
      { kind: 'section', label: 'Company' },
      { kind: 'leaf', label: 'Company / FY Rollover', hotkey: 'M', route: 'companies' },
    ],
  },
  {
    kind: 'menu',
    label: 'Alter',
    hotkey: 'A',
    title: 'List of Masters (Alter)',
    children: [
      { kind: 'section', label: 'Accounting Masters' },
      { kind: 'leaf', label: 'Ledgers', hotkey: 'L', route: 'settings', params: { settingsTab: 'led' } },
      { kind: 'leaf', label: 'Customers', hotkey: 'C', route: 'cust' },
      { kind: 'leaf', label: 'Vendors', hotkey: 'V', route: 'vend' },
      { kind: 'section', label: 'Inventory & HR' },
      { kind: 'leaf', label: 'Stock Items', hotkey: 'I', route: 'items' },
      { kind: 'leaf', label: 'Godowns', hotkey: 'G', route: 'settings', params: { settingsTab: 'godowns' } },
      { kind: 'leaf', label: 'Employees', hotkey: 'E', route: 'settings', params: { settingsTab: 'emp' } },
      { kind: 'section', label: 'Configuration' },
      { kind: 'leaf', label: 'Company Profile', hotkey: 'M', route: 'settings', params: { settingsTab: 'co' } },
      { kind: 'leaf', label: 'Appearance & Theme', hotkey: 'T', route: 'settings', params: { settingsTab: 'appearance' } },
    ],
  },
  { kind: 'leaf', label: 'Chart of Accounts', hotkey: 'H', route: 'coa' },

  { kind: 'section', label: 'Transactions' },
  { kind: 'leaf', label: 'Vouchers', hotkey: 'V', hint: 'F4–F9', route: 'vch', params: { vchType: 'Sales' } },
  { kind: 'leaf', label: 'Day Book', hotkey: 'K', route: 'day' },
  {
    kind: 'menu',
    label: 'Orders & Quotes',
    hotkey: 'O',
    title: 'Orders & Quotes',
    children: [
      { kind: 'section', label: 'Registers' },
      { kind: 'leaf', label: 'All Orders & Quotes', hotkey: 'A', route: 'orders' },
      { kind: 'section', label: 'Create' },
      { kind: 'leaf', label: 'Purchase Order', hotkey: 'P', route: 'order-new', params: { orderKind: 'PO' } },
      { kind: 'leaf', label: 'Quotation / Estimate', hotkey: 'Q', route: 'order-new', params: { orderKind: 'Quotation' } },
      { kind: 'leaf', label: 'Delivery Note', hotkey: 'D', route: 'order-new', params: { orderKind: 'Delivery Note' } },
    ],
  },
  { kind: 'leaf', label: 'Payroll', hotkey: 'Y', route: 'pay' },

  { kind: 'section', label: 'Utilities' },
  { kind: 'leaf', label: 'Banking (BRS)', hotkey: 'N', route: 'brs' },
  {
    kind: 'menu',
    label: 'Import / Export Data',
    hotkey: 'E',
    title: 'Import / Export & Backups',
    children: [
      { kind: 'section', label: 'Tally & Backups' },
      { kind: 'leaf', label: 'Tally XML Import / Export', hotkey: 'X', route: 'settings', params: { settingsTab: 'data' } },
      { kind: 'leaf', label: 'JSON Backup & Restore', hotkey: 'B', route: 'settings', params: { settingsTab: 'data' } },
      { kind: 'section', label: 'GST Portal' },
      { kind: 'leaf', label: 'GSTR-1 JSON & GSTR-2B', hotkey: 'G', route: 'gst' },
    ],
  },

  { kind: 'section', label: 'Reports' },
  { kind: 'leaf', label: 'Balance Sheet', hotkey: 'B', route: 'bs' },
  { kind: 'leaf', label: 'Profit & Loss A/c', hotkey: 'P', route: 'pl' },
  { kind: 'leaf', label: 'Stock Summary', hotkey: 'S', route: 'stock' },
  { kind: 'leaf', label: 'Ratio Analysis', hotkey: 'R', route: 'ratios' },
  { kind: 'leaf', label: 'Dashboard Overview', hotkey: 'M', route: 'dash' },
  {
    kind: 'menu',
    label: 'Display More Reports',
    hotkey: 'D',
    title: 'Display More Reports',
    children: [
      { kind: 'section', label: 'Accounting' },
      { kind: 'leaf', label: 'Trial Balance', hotkey: 'T', route: 'tb' },
      { kind: 'leaf', label: 'Day Book', hotkey: 'D', route: 'day' },
      {
        kind: 'menu',
        label: 'Account Books',
        hotkey: 'A',
        title: 'Account Books',
        children: [
          { kind: 'section', label: 'Summary & Ledgers' },
          { kind: 'leaf', label: 'Ledger', hotkey: 'L', route: 'ledger', params: { ledgerCode: '1002' } },
          { kind: 'section', label: 'Registers' },
          { kind: 'leaf', label: 'Sales Register', hotkey: 'S', route: 'inv' },
          { kind: 'leaf', label: 'Purchase Register', hotkey: 'P', route: 'bills' },
          { kind: 'leaf', label: 'Credit Note Register', hotkey: 'C', route: 'cn' },
          { kind: 'leaf', label: 'Debit Note Register', hotkey: 'D', route: 'dn' },
          { kind: 'leaf', label: 'Journal Register', hotkey: 'J', route: 'jv' },
        ],
      },
      {
        kind: 'menu',
        label: 'Statements of Accounts',
        hotkey: 'S',
        title: 'Statements of Accounts',
        children: [
          { kind: 'section', label: 'Outstandings' },
          { kind: 'leaf', label: 'Receivables (Debtors)', hotkey: 'R', route: 'out-rec' },
          { kind: 'leaf', label: 'Payables (Creditors)', hotkey: 'P', route: 'out-pay' },
        ],
      },
      { kind: 'section', label: 'Statutory Reports' },
      {
        kind: 'menu',
        label: 'GST Reports',
        hotkey: 'O',
        title: 'GST Reports',
        children: [
          { kind: 'section', label: 'Returns & Recon' },
          { kind: 'leaf', label: 'GSTR-1 / 2B / 3B Summary', hotkey: 'G', route: 'gst' },
        ],
      },
      { kind: 'leaf', label: 'TDS Register', hotkey: 'E', route: 'tds' },
      { kind: 'section', label: 'Compliance' },
      { kind: 'leaf', label: 'Audit Trail', hotkey: 'U', route: 'audit' },
    ],
  },

  { kind: 'section', label: 'Admin' },
  { kind: 'leaf', label: 'Companies & FY (Switch)', hotkey: 'Q', route: 'companies' },
];

type ActionNode = Exclude<GatewayNode, { kind: 'section' }>;

/** Highlight the single-letter Tally hotkey inside the menu label */
function renderHotkeyLabel(label: string, hotkey: string) {
  const idx = label.toLowerCase().indexOf(hotkey.toLowerCase());
  if (idx < 0) return label;
  return (
    <>
      {label.slice(0, idx)}
      <span className="gt-hk">{label[idx]}</span>
      {label.slice(idx + 1)}
    </>
  );
}

interface Crumb { title: string; nodes: GatewayNode[] }

export function GatewayView() {
  const {
    companies, data, period, navigate, switchCompany,
    setPeriodModalOpen, setSearchOpen, setCalcOpen,
  } = useApp();

  const [stack, setStack] = useState<Crumb[]>([{ title: 'Gateway of Tally', nodes: GATEWAY_TREE }]);
  const [activeIdx, setActiveIdx] = useState(0);

  const current = stack[stack.length - 1];
  const actionItems = useMemo(
    () => current.nodes.filter((n): n is ActionNode => n.kind !== 'section'),
    [current.nodes]
  );

  // Keep activeIdx within bounds when switching submenus
  useEffect(() => {
    setActiveIdx(0);
  }, [stack.length]);

  const activate = useCallback((node: ActionNode) => {
    if (node.kind === 'menu') {
      setStack((prev) => [...prev, { title: node.title, nodes: node.children }]);
    } else {
      navigate(node.route, node.params);
    }
  }, [navigate]);

  const goUp = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  /* Tally-style keyboard handler (Arrow keys, Enter, Backspace/Esc, single-letter hotkeys) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|SELECT|TEXTAREA/.test(target.tagName)) return;
      if (document.querySelector('.ov')) return; // Ignore while any modal is open
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % actionItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + actionItems.length) % actionItems.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (actionItems[activeIdx]) activate(actionItems[activeIdx]);
      } else if (e.key === 'ArrowRight') {
        const node = actionItems[activeIdx];
        if (node?.kind === 'menu') { e.preventDefault(); activate(node); }
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        if (stack.length > 1) { e.preventDefault(); goUp(); }
      } else if (e.key === 'Escape' && stack.length > 1) {
        e.preventDefault();
        e.stopPropagation(); // Keep inside Gateway tree instead of navigating out
        goUp();
      } else if (e.key.length === 1 && /^[a-z]$/i.test(e.key)) {
        const match = actionItems.find((n) => n.hotkey.toLowerCase() === e.key.toLowerCase());
        if (match) { e.preventDefault(); activate(match); }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [actionItems, activeIdx, activate, goUp, stack.length]);

  const stats = useMemo(() => {
    const tb = trialBalance(data, period.from, period.to);
    const bs = balanceSheet(data, period.to);
    const rec = outstandingAgeing(data, 'rec');
    const gst = gstSummary(data, period.from, period.to);
    const low = stockSummary(data).filter((s) => s.low).length;
    const lastDate = data.vch.length
      ? [...data.vch].sort((a, b) => b.date.localeCompare(a.date))[0].date
      : '';
    return { tbOk: Math.abs(tb.diff) < 0.01, bsOk: Math.abs(bs.diff) < 0.01, recTotal: rec.total, gstNet: gst.net.total, low, lastDate };
  }, [data, period]);

  let flatIdx = -1;

  return (
    <div className="gt-wrap">
      {/* Left Panel: Classic Tally Period + Active Company Info */}
      <div className="gt-left">
        <div className="gt-period-bar" style={{ cursor: 'pointer' }} onClick={() => setPeriodModalOpen(true)} title="Click or press Alt+F2 to change period">
          <div>
            <div className="lbl">Current Period</div>
            <div className="val">{period.mode === 'ALL' ? 'All Dates' : `${fmtDate(period.from)} to ${fmtDate(period.to)}`}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="lbl">Current Date</div>
            <div className="val">{fmtDate(todayISO())}</div>
          </div>
        </div>

        <div className="gt-co-card">
          <div className="gt-co-head">
            <span>List of Selected Companies</span>
            <span>Date of Last Entry</span>
          </div>
          {companies.map((c) => {
            const isActive = c.id === data.id;
            const lastEntry = isActive
              ? (stats.lastDate ? fmtDate(stats.lastDate) : 'No vouchers')
              : `${c.vch.length} voucher(s)`;
            return (
              <div key={c.id} className={`gt-co-row ${isActive ? 'active' : ''}`}>
                <button
                  type="button"
                  className="co-link"
                  onClick={() => (isActive ? navigate('companies') : void switchCompany(c.id))}
                >
                  {c.co.name}
                  <div className="muted" style={{ fontSize: 11.5, fontWeight: 400 }}>
                    FY {c.co.fy}{c.co.gstin ? ` · GSTIN ${c.co.gstin}` : ''}
                  </div>
                </button>
                <span className="mono muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{lastEntry}</span>
              </div>
            );
          })}
        </div>

        <div className="gt-health">
          <button className="gt-stat" onClick={() => navigate('tb')}>
            <small>Trial Balance</small>
            <b className={stats.tbOk ? 'ok-txt' : 'bad-txt'}>{stats.tbOk ? 'Balanced' : 'Diff!'}</b>
          </button>
          <button className="gt-stat" onClick={() => navigate('bs')}>
            <small>Balance Sheet</small>
            <b className={stats.bsOk ? 'ok-txt' : 'bad-txt'}>{stats.bsOk ? 'Balanced' : 'Diff!'}</b>
          </button>
          <button className="gt-stat" onClick={() => navigate('out-rec')}>
            <small>Receivables</small>
            <b>{inr0(stats.recTotal)}</b>
          </button>
          <button className="gt-stat" onClick={() => navigate('gst')}>
            <small>Net GST</small>
            <b className={stats.gstNet > 0 ? 'warn-txt' : 'ok-txt'}>{inr0(Math.abs(stats.gstNet))}</b>
          </button>
        </div>

        {stats.low > 0 && (
          <div className="note warn" style={{ marginBottom: 0 }}>
            <span><b>{stats.low} item(s)</b> at/below reorder level</span>
            <button className="btn sm" onClick={() => navigate('stock')}>Stock →</button>
          </div>
        )}
      </div>

      {/* Center Panel: Gateway of Tally Interactive Tree */}
      <div className="gt-tree-card" role="navigation" aria-label="Gateway of Tally menu">
        <div className="gt-tree-head">
          <h2>{current.title}</h2>
          <small>{stack.length > 1 ? 'Esc: Back' : `${data.vch.length} vouchers`}</small>
        </div>

        {stack.length > 1 && (
          <div className="gt-crumbs">
            {stack.map((c, i) => (
              <span key={c.title} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {i > 0 && <ChevronRight size={12} />}
                {i < stack.length - 1 ? (
                  <button type="button" onClick={() => setStack((p) => p.slice(0, i + 1))}>{c.title}</button>
                ) : (
                  <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{c.title}</span>
                )}
              </span>
            ))}
          </div>
        )}

        <div className="gt-tree-body">
          {current.nodes.map((node, idx) => {
            if (node.kind === 'section') {
              return <div key={`sec-${idx}`} className="gt-sec">{node.label}</div>;
            }
            flatIdx += 1;
            const myIdx = flatIdx;
            const isActive = myIdx === activeIdx;
            return (
              <button
                key={`${node.label}-${idx}`}
                type="button"
                className={`gt-row ${isActive ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(myIdx)}
                onClick={() => activate(node)}
              >
                <span className="gt-lbl">{renderHotkeyLabel(node.label, node.hotkey)}</span>
                {node.kind === 'menu' ? (
                  <ChevronRight size={15} style={{ opacity: 0.7 }} />
                ) : node.hint ? (
                  <span className="gt-hint">{node.hint}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="gt-tree-foot">
          <span>↑/↓ Move · Enter Open</span>
          <span>Highlighted letter jumps · Esc Back</span>
        </div>
      </div>

      {/* Right Panel: Classic Tally F-Key Button Bar */}
      <div className="gt-fkeys" aria-label="Function key shortcuts">
        <div className="fk-title">Shortcuts</div>
        <button className="gt-fkey" onClick={() => setPeriodModalOpen(true)}><b>Alt+F2</b><span>Period</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Contra' })}><b>F4</b><span>Contra</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Payment' })}><b>F5</b><span>Payment</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Receipt' })}><b>F6</b><span>Receipt</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Journal' })}><b>F7</b><span>Journal</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Sales' })}><b>F8</b><span>Sales</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Purchase' })}><b>F9</b><span>Purchase</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Credit Note' })}><b>^F8</b><span>Cr. Note</span></button>
        <button className="gt-fkey" onClick={() => navigate('vch', { vchType: 'Debit Note' })}><b>^F9</b><span>Dr. Note</span></button>
        <button className="gt-fkey" onClick={() => setSearchOpen(true)}><b>Ctrl+K</b><span>Go To</span></button>
        <button className="gt-fkey" onClick={() => setCalcOpen((p) => !p)}><b>Ctrl+N</b><span>Calc</span></button>
      </div>
    </div>
  );
}
