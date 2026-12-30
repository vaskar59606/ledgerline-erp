import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Building2, ChevronRight, FolderTree, LayoutDashboard, Plus,
} from 'lucide-react';
import { useApp, type RouteParams } from '../store';
import type { RouteId } from '../core/types';
import {
  accBal, balanceSheet, gstSummary, isBankCash, outstandingAgeing,
  profitAndLoss, stockSummary, trialBalance,
} from '../core/engine';
import { fmtDate, inr0, todayISO } from '../core/utils';

type HubNode =
  | { kind: 'section'; label: string }
  | {
      kind: 'leaf';
      label: string;
      /** Single-letter hotkey (case-insensitive) */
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
      children: HubNode[];
    };

const HUB_TREE: HubNode[] = [
  { kind: 'section', label: 'Masters' },
  {
    kind: 'menu',
    label: 'Create',
    hotkey: 'C',
    title: 'Create Master',
    children: [
      { kind: 'section', label: 'Accounting' },
      { kind: 'leaf', label: 'Ledger', hotkey: 'L', route: 'settings', params: { settingsTab: 'led' } },
      { kind: 'leaf', label: 'Customer (Debtor)', hotkey: 'C', route: 'cust' },
      { kind: 'leaf', label: 'Vendor (Creditor)', hotkey: 'V', route: 'vend' },
      { kind: 'section', label: 'Inventory' },
      { kind: 'leaf', label: 'Stock Item', hotkey: 'I', route: 'items' },
      { kind: 'leaf', label: 'Godown / Warehouse', hotkey: 'G', route: 'settings', params: { settingsTab: 'godowns' } },
      { kind: 'section', label: 'Orders & HR' },
      { kind: 'leaf', label: 'Purchase Order', hotkey: 'P', route: 'order-new', params: { orderKind: 'PO' } },
      { kind: 'leaf', label: 'Quotation', hotkey: 'Q', route: 'order-new', params: { orderKind: 'Quotation' } },
      { kind: 'leaf', label: 'Employee', hotkey: 'E', route: 'settings', params: { settingsTab: 'emp' } },
      { kind: 'section', label: 'Organization' },
      { kind: 'leaf', label: 'Company / FY Rollover', hotkey: 'M', route: 'companies' },
    ],
  },
  {
    kind: 'menu',
    label: 'Alter',
    hotkey: 'A',
    title: 'Alter Master',
    children: [
      { kind: 'section', label: 'Accounting' },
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

  { kind: 'section', label: 'Banking & Data' },
  { kind: 'leaf', label: 'Bank Reconciliation', hotkey: 'N', route: 'brs' },
  {
    kind: 'menu',
    label: 'Data Exchange & Backups',
    hotkey: 'E',
    title: 'Data Exchange & Backups',
    children: [
      { kind: 'section', label: 'Backups & Migration' },
      { kind: 'leaf', label: 'XML Import / Export', hotkey: 'X', route: 'settings', params: { settingsTab: 'data' } },
      { kind: 'leaf', label: 'JSON Backup & Restore', hotkey: 'B', route: 'settings', params: { settingsTab: 'data' } },
      { kind: 'section', label: 'Tax Portal' },
      { kind: 'leaf', label: 'GSTR-1 JSON & GSTR-2B', hotkey: 'G', route: 'gst' },
    ],
  },

  { kind: 'section', label: 'Reports' },
  { kind: 'leaf', label: 'Balance Sheet', hotkey: 'B', route: 'bs' },
  { kind: 'leaf', label: 'Profit & Loss', hotkey: 'P', route: 'pl' },
  { kind: 'leaf', label: 'Stock Summary', hotkey: 'S', route: 'stock' },
  { kind: 'leaf', label: 'Ratio Analysis', hotkey: 'R', route: 'ratios' },
  { kind: 'leaf', label: 'Analytics Dashboard', hotkey: 'L', route: 'dash' },
  {
    kind: 'menu',
    label: 'More Reports',
    hotkey: 'M',
    title: 'More Reports',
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
        hotkey: 'G',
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

  { kind: 'section', label: 'System' },
  { kind: 'leaf', label: 'Companies & FY', hotkey: 'F', route: 'companies' },
  { kind: 'leaf', label: 'Settings', hotkey: 'G', route: 'settings' },
];

type ActionNode = Exclude<HubNode, { kind: 'section' }>;

/** Highlight the single-letter hotkey inline inside the label text */
function renderHotkeyLabel(label: string, hotkey: string) {
  const idx = label.toLowerCase().indexOf(hotkey.toLowerCase());
  if (idx < 0) return label;
  return (
    <>
      {label.slice(0, idx)}
      <span className="hub-hk">{label[idx]}</span>
      {label.slice(idx + 1)}
    </>
  );
}

interface Crumb { title: string; nodes: HubNode[] }

export function CommandHubView() {
  const {
    companies, data, period, navigate, switchCompany,
    setPeriodModalOpen, setSearchOpen, setCalcOpen,
  } = useApp();

  const [stack, setStack] = useState<Crumb[]>([{ title: 'Command Hub', nodes: HUB_TREE }]);
  const [activeIdx, setActiveIdx] = useState(0);

  const current = stack[stack.length - 1];
  const actionItems = useMemo(
    () => current.nodes.filter((n): n is ActionNode => n.kind !== 'section'),
    [current.nodes]
  );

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

  /* Keyboard-first tree navigation (Arrow keys, Enter, Left/Backspace/Esc, single-letter hotkeys) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|SELECT|TEXTAREA/.test(target.tagName)) return;
      if (document.querySelector('.ov')) return;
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
        e.stopPropagation();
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
    const pay = outstandingAgeing(data, 'pay');
    const bankCash = data.acc.filter(isBankCash).reduce((s, a) => s + accBal(data, a.code), 0);
    const cash = accBal(data, '1001');
    const pnl = profitAndLoss(data, period.from, period.to);
    const gst = gstSummary(data, period.from, period.to);
    const low = stockSummary(data).filter((s) => s.low).length;
    const lastDate = data.vch.length
      ? [...data.vch].sort((a, b) => b.date.localeCompare(a.date))[0].date
      : '';
    return {
      tbOk: Math.abs(tb.diff) < 0.01,
      bsOk: Math.abs(bs.diff) < 0.01,
      recTotal: rec.total,
      recCount: rec.bills.length,
      recOverdue: rec.bills.filter((b) => b.overdueDays > 0).length,
      payTotal: pay.total,
      payCount: pay.bills.length,
      bankCash,
      cash,
      netProfit: pnl.netProfit,
      totSales: pnl.totSales,
      gstNet: gst.net.total,
      low,
      lastDate,
    };
  }, [data, period]);

  const periodTxt = period.mode === 'ALL'
    ? 'All Dates'
    : `${fmtDate(period.from)} → ${fmtDate(period.to)}`;

  let flatIdx = -1;

  return (
    <div className="hub-root">
      {/* Executive Header Card */}
      <section className="hub-hero">
        <div style={{ minWidth: 0 }}>
          <h1>
            <span>{data.co.name}</span>
          </h1>
          <div className="flex" style={{ gap: 6 }}>
            <span className="hub-chip">FY {data.co.fy}</span>
            {data.co.gstin && <span className="hub-chip">{data.co.gstin}</span>}
            <span className="hub-chip">{fmtDate(todayISO())}</span>
            <button
              type="button"
              className="hub-chip"
              style={{ cursor: 'pointer', color: 'var(--acc)', borderColor: 'var(--line-2)' }}
              onClick={() => setPeriodModalOpen(true)}
              title="Click or press Alt+F2 to change accounting period"
            >
              Period: {periodTxt}
            </button>
          </div>
        </div>
        <div className="flex" style={{ gap: 8 }}>
          <button className="btn pri" onClick={() => navigate('vch', { vchType: 'Sales' })}>
            <Plus size={14} /> Sales Invoice
          </button>
          <button className="btn" onClick={() => navigate('vch', { vchType: 'Receipt' })}>
            <Plus size={14} /> Receipt
          </button>
          <button className="btn" onClick={() => navigate('dash')}>
            <LayoutDashboard size={14} /> Dashboard
          </button>
        </div>
      </section>

      <div className="hub-grid">
        {/* Left: Hierarchical Keyboard-Driven Command Tree */}
        <section className="hub-tree" role="navigation" aria-label="Command Hub">
          <div className="hub-tree-head">
            <h2>
              <FolderTree size={16} />
              <span>{current.title}</span>
            </h2>
            <small className="muted">
              {stack.length > 1 ? 'Esc: Back' : `${data.vch.length} vouchers`}
            </small>
          </div>

          {stack.length > 1 && (
            <div className="hub-crumbs">
              {stack.map((c, i) => (
                <span key={`${c.title}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {i > 0 && <ChevronRight size={12} />}
                  {i < stack.length - 1 ? (
                    <button type="button" onClick={() => setStack((p) => p.slice(0, i + 1))}>
                      {c.title}
                    </button>
                  ) : (
                    <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{c.title}</span>
                  )}
                </span>
              ))}
            </div>
          )}

          <div className="hub-tree-list">
            {current.nodes.map((node, idx) => {
              if (node.kind === 'section') {
                return <div key={`sec-${idx}`} className="hub-sec">{node.label}</div>;
              }
              flatIdx += 1;
              const myIdx = flatIdx;
              const isActive = myIdx === activeIdx;
              return (
                <button
                  key={`${node.label}-${idx}`}
                  type="button"
                  className={`hub-item ${isActive ? 'active' : ''}`}
                  onMouseEnter={() => setActiveIdx(myIdx)}
                  onClick={() => activate(node)}
                >
                  <span className="hub-item-lbl">{renderHotkeyLabel(node.label, node.hotkey)}</span>
                  {node.kind === 'menu' ? (
                    <ChevronRight size={15} style={{ opacity: 0.6, flex: 'none' }} />
                  ) : node.hint ? (
                    <span className="hub-item-hint">{node.hint}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="hub-tree-foot">
            <span>↑/↓ Move · Enter Open</span>
            <span>Underlined letter jumps · Esc Back</span>
          </div>
        </section>

        {/* Right: KPIs, Integrity Strip, Function Keys & Companies */}
        <div className="hub-side">
          <div className="hub-kpis">
            <button type="button" className="hub-kpi" onClick={() => navigate('out-rec')}>
              <small>Receivables</small>
              <b>{inr0(stats.recTotal)}</b>
              <span>
                {stats.recCount} open
                {stats.recOverdue > 0 ? ` · ${stats.recOverdue} overdue` : ''}
              </span>
            </button>
            <button type="button" className="hub-kpi" onClick={() => navigate('out-pay')}>
              <small>Payables</small>
              <b>{inr0(stats.payTotal)}</b>
              <span>{stats.payCount} open bill(s)</span>
            </button>
            <button type="button" className="hub-kpi" onClick={() => navigate('brs')}>
              <small>Bank &amp; Cash</small>
              <b>{inr0(stats.bankCash)}</b>
              <span>Cash {inr0(stats.cash)} · Bank {inr0(stats.bankCash - stats.cash)}</span>
            </button>
            <button type="button" className="hub-kpi" onClick={() => navigate('pl')}>
              <small>Net Profit</small>
              <b className={stats.netProfit >= 0 ? 'ok-txt' : 'bad-txt'}>{inr0(stats.netProfit)}</b>
              <span>Sales {inr0(stats.totSales)}</span>
            </button>
          </div>

          {/* Integrity & Tax Status Strip */}
          <div className="card" style={{ padding: '10px 14px' }}>
            <div className="flex" style={{ justifyContent: 'space-between', gap: 8 }}>
              <button type="button" className="lk" style={{ color: 'inherit', fontSize: 12 }} onClick={() => navigate('tb')}>
                <span className="muted">TB </span>
                <span className={`badge ${stats.tbOk ? 'ok' : 'bad'}`}>{stats.tbOk ? 'Balanced' : 'Diff!'}</span>
              </button>
              <button type="button" className="lk" style={{ color: 'inherit', fontSize: 12 }} onClick={() => navigate('bs')}>
                <span className="muted">BS </span>
                <span className={`badge ${stats.bsOk ? 'ok' : 'bad'}`}>{stats.bsOk ? 'Balanced' : 'Diff!'}</span>
              </button>
              <button type="button" className="lk" style={{ color: 'inherit', fontSize: 12 }} onClick={() => navigate('gst')}>
                <span className="muted">GST </span>
                <span className={`badge ${stats.gstNet > 0 ? 'warn' : 'ok'}`}>
                  {inr0(Math.abs(stats.gstNet))} {stats.gstNet >= 0 ? 'Payable' : 'ITC'}
                </span>
              </button>
            </div>
          </div>

          {stats.low > 0 && (
            <div className="note warn" style={{ marginBottom: 0 }}>
              <span><b>{stats.low} item(s)</b> at or below reorder level.</span>
              <button className="btn sm" onClick={() => navigate('stock')}>
                View Stock <ArrowRight size={12} />
              </button>
            </div>
          )}

          {/* Quick Function Keys */}
          <div className="card" style={{ padding: '13px 15px' }}>
            <h3 style={{ marginBottom: 9 }}>Quick Voucher Keys</h3>
            <div className="hub-keys">
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Contra' })}><b>F4</b><span>Contra</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Payment' })}><b>F5</b><span>Payment</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Receipt' })}><b>F6</b><span>Receipt</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Journal' })}><b>F7</b><span>Journal</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Sales' })}><b>F8</b><span>Sales</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Purchase' })}><b>F9</b><span>Purchase</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Credit Note' })}><b>^F8</b><span>Cr. Note</span></button>
              <button type="button" className="hub-key" onClick={() => navigate('vch', { vchType: 'Debit Note' })}><b>^F9</b><span>Dr. Note</span></button>
              <button type="button" className="hub-key" onClick={() => setSearchOpen(true)}><b>Ctrl+K</b><span>Go To</span></button>
              <button type="button" className="hub-key" onClick={() => setCalcOpen((p) => !p)}><b>Ctrl+N</b><span>Calc</span></button>
            </div>
          </div>

          {/* Companies Switcher */}
          <div className="card flush">
            <div className="ph" style={{ padding: '10px 15px' }}>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <Building2 size={14} /> Companies ({companies.length})
              </h2>
              <span className="sp" />
              <button type="button" className="lk" style={{ fontSize: 12 }} onClick={() => navigate('companies')}>
                Manage / FY Rollover →
              </button>
            </div>
            <div>
              {companies.map((c) => {
                const isActive = c.id === data.id;
                const lastEntry = isActive
                  ? (stats.lastDate ? `Last: ${fmtDate(stats.lastDate)}` : 'No vouchers')
                  : `${c.vch.length} voucher(s)`;
                return (
                  <div key={c.id} className={`hub-co-row ${isActive ? 'active' : ''}`}>
                    <button
                      type="button"
                      className="hub-co-btn"
                      onClick={() => (isActive ? navigate('companies') : void switchCompany(c.id))}
                    >
                      <div>{c.co.name}</div>
                      <small className="muted" style={{ fontWeight: 400, fontSize: 11 }}>
                        FY {c.co.fy}{c.co.gstin ? ` · ${c.co.gstin}` : ''}
                      </small>
                    </button>
                    <div className="flex" style={{ gap: 6, flex: 'none' }}>
                      <span className="mono muted" style={{ fontSize: 11 }}>{lastEntry}</span>
                      {isActive && <span className="badge ok">Active</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
