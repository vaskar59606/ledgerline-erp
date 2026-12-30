import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity, ArrowLeftRight, BookOpen, Building2, Calculator, Clock, FileCheck,
  FileText, FolderTree, History, Inbox, LayoutDashboard, List, Menu, Package,
  PenSquare, Receipt, RotateCcw, Scale, Search, Settings, ShieldCheck,
  Tag, TrendingUp, Users, Warehouse, HelpCircle, Factory,
} from 'lucide-react';
import { AppProvider, useApp } from './store';
import type { RouteId, VoucherType } from './core/types';
import { outstandingAgeing, stockSummary } from './core/engine';
import { fmtDate } from './core/utils';
import { CommandPalette, CalculatorBar, PeriodModal, ShortcutsModal } from './components/Overlays';
import { InvoiceModal } from './components/InvoiceModal';
import { PayslipModal } from './components/PayslipModal';
import { CommandHubView } from './views/CommandHub';
import { DashboardView } from './views/Dashboard';
import { VoucherRegister } from './views/VoucherRegister';
import { VoucherEntryView } from './views/VoucherEntry';
import { BalanceSheetView, CoaView, LedgerView, ProfitLossView, RatiosCashFlowView, TrialBalanceView } from './views/Reports';
import { GstSummaryView, OutstandingView, TdsView } from './views/GstAndTds';
import { ItemsView, OrderFormView, OrdersView, StockView } from './views/InventoryAndOrders';
import { BrsView, PayrollView } from './views/BankingAndPayroll';
import { AuditTrailView, CompaniesView, PartiesView, SettingsView } from './views/MastersAndAdmin';

type NavEntry = { grp: string } | { id: RouteId; label: string; icon: ReactNode; pill?: number };

const ROUTE_TITLES: Record<RouteId, string> = {
  hub: 'Command Hub',
  dash: 'Dashboard',
  coa: 'Chart of Accounts',
  cust: 'Customers',
  vend: 'Vendors',
  items: 'Stock Items',
  vch: 'Voucher Entry',
  day: 'Day Book',
  orders: 'Orders & Quotes',
  'order-new': 'New Order / Quote',
  pay: 'Payroll',
  brs: 'Bank Reconcile',
  bs: 'Balance Sheet',
  pl: 'Profit & Loss',
  stock: 'Stock Summary',
  ratios: 'Ratios & Cash Flow',
  tb: 'Trial Balance',
  inv: 'Sales Register',
  bills: 'Purchase Register',
  cn: 'Credit Notes',
  dn: 'Debit Notes',
  jv: 'Journal Register',
  'out-rec': 'Receivables',
  'out-pay': 'Payables',
  gst: 'GST Reports',
  tds: 'TDS Register',
  ledger: 'Ledger Statement',
  companies: 'Companies & FY',
  audit: 'Audit Trail',
  settings: 'Settings',
};

function Shell() {
  const {
    data, route, period, navigate, goBack, setPeriodMode,
    setCalcOpen, setSearchOpen, setHelpOpen,
    setPeriodModalOpen, openInvoice, openPayslip,
  } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);

  const overdueCnt = outstandingAgeing(data, 'rec').bills.filter((b) => b.overdueDays > 0).length;
  const lowCnt = stockSummary(data).filter((s) => s.low).length;

  const navItems: NavEntry[] = [
    { grp: 'Workspace' },
    { id: 'hub', label: 'Command Hub', icon: <FolderTree size={16} /> },
    { id: 'dash', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
    { grp: 'Masters' },
    { id: 'coa', label: 'Chart of Accounts', icon: <List size={16} /> },
    { id: 'cust', label: 'Customers', icon: <Users size={16} /> },
    { id: 'vend', label: 'Vendors', icon: <Factory size={16} /> },
    { id: 'items', label: 'Stock Items', icon: <Tag size={16} /> },
    { grp: 'Transactions' },
    { id: 'vch', label: 'Voucher Entry', icon: <PenSquare size={16} /> },
    { id: 'day', label: 'Day Book', icon: <BookOpen size={16} /> },
    { id: 'orders', label: 'Orders & Quotes', icon: <Package size={16} /> },
    { id: 'pay', label: 'Payroll', icon: <Users size={16} /> },
    { grp: 'Banking' },
    { id: 'brs', label: 'Bank Reconcile', icon: <ArrowLeftRight size={16} /> },
    { grp: 'Reports' },
    { id: 'bs', label: 'Balance Sheet', icon: <FileCheck size={16} /> },
    { id: 'pl', label: 'Profit & Loss', icon: <TrendingUp size={16} /> },
    { id: 'stock', label: 'Stock Summary', icon: <Warehouse size={16} />, pill: lowCnt || undefined },
    { id: 'ratios', label: 'Ratios & Cash Flow', icon: <Activity size={16} /> },
    { id: 'tb', label: 'Trial Balance', icon: <Scale size={16} /> },
    { id: 'inv', label: 'Sales Register', icon: <FileText size={16} /> },
    { id: 'bills', label: 'Purchase Register', icon: <Inbox size={16} /> },
    { id: 'cn', label: 'Credit Notes', icon: <RotateCcw size={16} /> },
    { id: 'dn', label: 'Debit Notes', icon: <RotateCcw size={16} /> },
    { id: 'jv', label: 'Journal Register', icon: <PenSquare size={16} /> },
    { id: 'out-rec', label: 'Receivables', icon: <Clock size={16} />, pill: overdueCnt || undefined },
    { id: 'out-pay', label: 'Payables', icon: <Clock size={16} /> },
    { id: 'gst', label: 'GST Reports', icon: <ShieldCheck size={16} /> },
    { id: 'tds', label: 'TDS Register', icon: <Receipt size={16} /> },
    { grp: 'System' },
    { id: 'companies', label: 'Companies & FY', icon: <Building2 size={16} /> },
    { id: 'audit', label: 'Audit Trail', icon: <History size={16} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={16} /> },
  ];

  /* Global Keyboard Shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = Boolean(target && /INPUT|SELECT|TEXTAREA/.test(target.tagName));
      const k = e.key.toLowerCase();
      if (((e.ctrlKey || e.metaKey) && k === 'k') || (e.altKey && k === 'g')) {
        e.preventDefault(); setSearchOpen(true); return;
      }
      if (e.ctrlKey && k === 'n') { e.preventDefault(); setCalcOpen((p) => !p); return; }
      if (e.altKey && e.key === 'F2') { e.preventDefault(); setPeriodModalOpen(true); return; }
      if (e.key === 'F1' || (e.key === '?' && !typing)) { e.preventDefault(); setHelpOpen(true); return; }
      if (e.key === 'Escape') {
        setSearchOpen(false); setHelpOpen(false); setPeriodModalOpen(false);
        openInvoice(null); openPayslip(null); setNewMenuOpen(false);
        if (['vch', 'ledger', 'order-new'].includes(route)) goBack();
        else if (route !== 'hub') navigate('hub');
        return;
      }
      const vMap: Record<string, VoucherType> = e.ctrlKey
        ? { F8: 'Credit Note', F9: 'Debit Note' }
        : { F4: 'Contra', F5: 'Payment', F6: 'Receipt', F7: 'Journal', F8: 'Sales', F9: 'Purchase' };
      if (vMap[e.key] && !e.altKey) {
        e.preventDefault(); navigate('vch', { vchType: vMap[e.key] });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, navigate, goBack, setSearchOpen, setCalcOpen, setHelpOpen, setPeriodModalOpen, openInvoice, openPayslip]);

  useEffect(() => {
    const closeMenu = () => setNewMenuOpen(false);
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, []);

  const periodTxt = period.mode === 'ALL' ? 'All Dates' : `${fmtDate(period.from)} → ${fmtDate(period.to)}`;

  const renderPage = () => {
    switch (route) {
      case 'hub': return <CommandHubView />;
      case 'dash': return <DashboardView />;
      case 'day': return <VoucherRegister title="Day Book" sub="All double-entry vouchers in period." types={['Sales', 'Purchase', 'Receipt', 'Payment', 'Contra', 'Journal', 'Credit Note', 'Debit Note', 'Payroll']} />;
      case 'inv': return <VoucherRegister title="Sales Register" sub="GST tax invoices with dynamic settlement status." types={['Sales']} newType="Sales" newLabel="+ New Invoice (F8)" />;
      case 'bills': return <VoucherRegister title="Purchase Register" sub="Vendor bills with Input Tax Credit and TDS deductions." types={['Purchase']} newType="Purchase" newLabel="+ New Bill (F9)" />;
      case 'cn': return <VoucherRegister title="Credit Notes" sub="Sales returns adjusting party balance & Output GST." types={['Credit Note']} newType="Credit Note" newLabel="+ New Credit Note" />;
      case 'dn': return <VoucherRegister title="Debit Notes" sub="Purchase returns adjusting vendor balance & Input GST." types={['Debit Note']} newType="Debit Note" newLabel="+ New Debit Note" />;
      case 'jv': return <VoucherRegister title="Journal Register" sub="Double-entry adjustment vouchers." types={['Journal']} newType="Journal" newLabel="+ New Journal (F7)" />;
      case 'vch': return <VoucherEntryView />;
      case 'out-rec': return <OutstandingView kind="rec" />;
      case 'out-pay': return <OutstandingView kind="pay" />;
      case 'cust': return <PartiesView group="Sundry Debtors" title="Customers" />;
      case 'vend': return <PartiesView group="Sundry Creditors" title="Vendors" />;
      case 'orders': return <OrdersView />;
      case 'order-new': return <OrderFormView />;
      case 'coa': return <CoaView />;
      case 'ledger': return <LedgerView />;
      case 'brs': return <BrsView />;
      case 'stock': return <StockView />;
      case 'items': return <ItemsView />;
      case 'tb': return <TrialBalanceView />;
      case 'pl': return <ProfitLossView />;
      case 'bs': return <BalanceSheetView />;
      case 'ratios': return <RatiosCashFlowView />;
      case 'gst': return <GstSummaryView />;
      case 'tds': return <TdsView />;
      case 'pay': return <PayrollView />;
      case 'companies': return <CompaniesView />;
      case 'audit': return <AuditTrailView />;
      case 'settings': return <SettingsView />;
      default: return <CommandHubView />;
    }
  };

  return (
    <div className="app-shell">
      {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <button className="co-brand" onClick={() => { navigate('companies'); setMobileOpen(false); }} title="Switch company / FY rollover">
          <div className="co-logo">{(data.co.name[0] || 'L').toUpperCase()}</div>
          <div className="co-meta">
            <b>{data.co.name}</b>
            <small>FY {data.co.fy}{data.co.gstin ? ` · ${data.co.gstin.slice(0, 2)}` : ''}</small>
          </div>
        </button>
        <nav>
          {navItems.map((it, idx) => 'grp' in it ? (
            <div key={idx} className="grp">{it.grp}</div>
          ) : (
            <button
              key={it.id}
              className={`nav-btn ${route === it.id ? 'on' : ''}`}
              title={it.label}
              onClick={() => { navigate(it.id); setMobileOpen(false); }}
            >
              <span className="ic">{it.icon}</span>
              <span className="lbl">{it.label}</span>
              {it.pill ? <span className="nav-pill">{it.pill}</span> : null}
            </button>
          ))}
        </nav>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            className="btn"
            aria-label="Toggle sidebar"
            onClick={() => (matchMedia('(max-width: 860px)').matches ? setMobileOpen((p) => !p) : setCollapsed((p) => !p))}
          >
            <Menu size={16} />
          </button>
          <span className="topbar-title hide-sm">{ROUTE_TITLES[route]}</span>
          <button className="btn search-trigger" onClick={() => setSearchOpen(true)}>
            <span className="st-l"><Search size={14} /> Search or go to…</span>
            <kbd className="hide-sm">Ctrl K</kbd>
          </button>
          <div className="dd">
            <button className="btn pri" onClick={(e) => { e.stopPropagation(); setNewMenuOpen((p) => !p); }}>+ New ▾</button>
            {newMenuOpen && (
              <div className="menu" role="menu">
                {(['Sales', 'Purchase', 'Receipt', 'Payment', 'Contra', 'Journal', 'Credit Note', 'Debit Note'] as VoucherType[]).map((t) => (
                  <button key={t} onClick={() => { setNewMenuOpen(false); navigate('vch', { vchType: t }); }}>
                    {t} Voucher
                  </button>
                ))}
                <hr />
                <button onClick={() => { setNewMenuOpen(false); navigate('order-new', { orderKind: 'PO' }); }}>Purchase Order</button>
                <button onClick={() => { setNewMenuOpen(false); navigate('order-new', { orderKind: 'Quotation' }); }}>Quotation</button>
                <button onClick={() => { setNewMenuOpen(false); navigate('cust'); }}>New Customer</button>
                <button onClick={() => { setNewMenuOpen(false); navigate('vend'); }}>New Vendor</button>
                <button onClick={() => { setNewMenuOpen(false); navigate('items'); }}>New Item</button>
              </div>
            )}
          </div>
          <div className="sp hide-sm" />
          <select
            className="btn hide-sm"
            value={period.mode}
            aria-label="Accounting period"
            onChange={(e) => e.target.value === 'CUSTOM' ? setPeriodModalOpen(true) : setPeriodMode(e.target.value as typeof period.mode)}
          >
            <option value="FY">This FY</option>
            <option value="Q">This Quarter</option>
            <option value="M">This Month</option>
            <option value="ALL">All Dates</option>
            <option value="CUSTOM">Custom…</option>
          </select>
          <span className="period-badge hide-sm" onClick={() => setPeriodModalOpen(true)} title="Click or Alt+F2">{periodTxt}</span>
          <button className="btn hide-sm" onClick={() => setCalcOpen((p) => !p)} title="Calculator (Ctrl+N)"><Calculator size={15} /></button>
          <button className="btn hide-sm" onClick={() => setHelpOpen(true)} title="Keyboard shortcuts"><HelpCircle size={15} /></button>
        </header>

        <main className="content">{renderPage()}</main>
        <CalculatorBar />

        <nav className="tabbar" aria-label="Mobile tabs">
          <button className={route === 'hub' ? 'on' : ''} onClick={() => navigate('hub')}><FolderTree size={18} />Hub</button>
          <button className={route === 'day' ? 'on' : ''} onClick={() => navigate('day')}><BookOpen size={18} />Day Book</button>
          <button className={route === 'vch' ? 'on' : ''} onClick={() => navigate('vch', { vchType: 'Sales' })}><PenSquare size={18} />New</button>
          <button className={route === 'tb' ? 'on' : ''} onClick={() => navigate('tb')}><Scale size={18} />Books</button>
          <button onClick={() => setMobileOpen(true)}><Menu size={18} />More</button>
        </nav>
      </div>

      <CommandPalette />
      <PeriodModal />
      <ShortcutsModal />
      <InvoiceModal />
      <PayslipModal />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
