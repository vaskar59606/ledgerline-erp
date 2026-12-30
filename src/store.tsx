import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CompanyData, OrderDoc, PeriodFilter, PeriodMode, RouteId, VoucherType } from './core/types';
import { buildPeriod } from './core/utils';
import {
  deleteCompanyById, getPref, listCompanies, loadInitialWorkspace, saveCompany, setPref,
} from './db/database';
import { addAudit } from './core/engine';

export interface RouteParams {
  vchType?: VoucherType;
  editNo?: string;
  ledgerCode?: string;
  itemName?: string;
  prefillParty?: string;
  prefillBill?: string;
  prefillAmt?: number;
  convertOrder?: OrderDoc;
  settingsTab?: string;
  orderKind?: 'PO' | 'Quotation' | 'Delivery Note';
}

interface AppCtx {
  ready: boolean;
  companies: CompanyData[];
  data: CompanyData;
  route: RouteId;
  params: RouteParams;
  period: PeriodFilter;
  theme: '' | 'light' | 'dark';
  dense: boolean;
  calcOpen: boolean;
  searchOpen: boolean;
  helpOpen: boolean;
  periodModalOpen: boolean;
  invoiceNo: string | null;
  payslipEmpId: string | null;
  navigate: (route: RouteId, params?: RouteParams) => void;
  goBack: () => void;
  updateCompany: (fn: (draft: CompanyData) => CompanyData) => Promise<void>;
  switchCompany: (id: string) => Promise<void>;
  addCompany: (co: CompanyData) => Promise<void>;
  removeCompany: (id: string) => Promise<void>;
  setPeriodMode: (mode: PeriodMode, from?: string, to?: string) => void;
  setThemeMode: (mode: '' | 'light' | 'dark') => void;
  setDenseMode: (dense: boolean) => void;
  setCalcOpen: (open: boolean | ((p: boolean) => boolean)) => void;
  setSearchOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setPeriodModalOpen: (open: boolean) => void;
  openInvoice: (no: string | null) => void;
  openPayslip: (empId: string | null) => void;
  toast: (msg: string) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [companies, setCompanies] = useState<CompanyData[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [route, setRoute] = useState<RouteId>('gateway');
  const [prevRoute, setPrevRoute] = useState<RouteId>('gateway');
  const [params, setParams] = useState<RouteParams>({});
  const [period, setPeriod] = useState<PeriodFilter>({ mode: 'FY', from: '', to: '' });
  const [theme, setTheme] = useState<'' | 'light' | 'dark'>('');
  const [dense, setDense] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState<string | null>(null);
  const [payslipEmpId, setPayslipEmpId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { companies: list, activeId: aid } = await loadInitialWorkspace();
      const savedTheme = (await getPref('theme', '')) as '' | 'light' | 'dark';
      const savedDense = (await getPref('dense', '0')) === '1';
      setCompanies(list);
      setActiveId(aid);
      const active = list.find((c) => c.id === aid) || list[0];
      setPeriod(buildPeriod('FY', active.co.fy));
      setTheme(savedTheme);
      setDense(savedDense);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (theme) document.documentElement.setAttribute('data-theme', theme);
    else document.documentElement.removeAttribute('data-theme');
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('dense', dense);
  }, [dense]);

  const data = companies.find((c) => c.id === activeId) || companies[0];

  useEffect(() => {
    if (data) document.title = `${data.co.name} · Ledgerline ERP`;
  }, [data]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const navigate = useCallback((next: RouteId, nextParams: RouteParams = {}) => {
    setRoute((cur) => {
      if (cur !== next && !['vch', 'ledger', 'order-new'].includes(next)) {
        setPrevRoute(cur);
      } else if (cur !== next && !['vch', 'ledger', 'order-new'].includes(cur)) {
        setPrevRoute(cur);
      }
      return next;
    });
    setParams(nextParams);
  }, []);

  const goBack = useCallback(() => {
    setRoute(prevRoute || 'dash');
    setParams({});
  }, [prevRoute]);

  const updateCompany = useCallback(async (fn: (draft: CompanyData) => CompanyData) => {
    setCompanies((prev) => {
      const idx = prev.findIndex((c) => c.id === activeId);
      if (idx < 0) return prev;
      const updated = { ...fn(structuredClone(prev[idx])), updatedAt: new Date().toISOString() };
      void saveCompany(updated);
      const copy = [...prev];
      copy[idx] = updated;
      return copy;
    });
  }, [activeId]);

  const switchCompany = useCallback(async (id: string) => {
    const target = companies.find((c) => c.id === id);
    if (!target) return;
    setActiveId(id);
    await setPref('activeCompanyId', id);
    setPeriod(buildPeriod('FY', target.co.fy));
    setRoute('dash');
    setParams({});
    toast(`Switched to ${target.co.name} (FY ${target.co.fy})`);
  }, [companies, toast]);

  const addCompany = useCallback(async (co: CompanyData) => {
    const stamped = { ...co, updatedAt: new Date().toISOString() };
    await saveCompany(stamped);
    await setPref('activeCompanyId', stamped.id);
    const list = await listCompanies();
    setCompanies(list);
    setActiveId(stamped.id);
    setPeriod(buildPeriod('FY', stamped.co.fy));
    setRoute('dash');
    setParams({});
  }, []);

  const removeCompany = useCallback(async (id: string) => {
    if (companies.length <= 1) { toast('Cannot delete the only company'); return; }
    await deleteCompanyById(id);
    const list = await listCompanies();
    setCompanies(list);
    if (activeId === id) {
      setActiveId(list[0].id);
      await setPref('activeCompanyId', list[0].id);
      setPeriod(buildPeriod('FY', list[0].co.fy));
    }
    toast('Company deleted');
  }, [companies.length, activeId, toast]);

  const setPeriodMode = useCallback((mode: PeriodMode, from = '', to = '') => {
    if (!data) return;
    setPeriod(buildPeriod(mode, data.co.fy, from, to));
  }, [data]);

  const setThemeMode = useCallback((mode: '' | 'light' | 'dark') => {
    setTheme(mode);
    void setPref('theme', mode);
  }, []);

  const setDenseMode = useCallback((val: boolean) => {
    setDense(val);
    void setPref('dense', val ? '1' : '0');
  }, []);

  if (!ready || !data) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: 'var(--bg)', color: 'var(--mute)' }}>
        Loading Ledgerline ERP (IndexedDB)…
      </div>
    );
  }

  return (
    <Ctx.Provider
      value={{
        ready, companies, data, route, params, period, theme, dense,
        calcOpen, searchOpen, helpOpen, periodModalOpen, invoiceNo, payslipEmpId,
        navigate, goBack, updateCompany, switchCompany, addCompany, removeCompany,
        setPeriodMode, setThemeMode, setDenseMode, setCalcOpen, setSearchOpen,
        setHelpOpen, setPeriodModalOpen, openInvoice: setInvoiceNo, openPayslip: setPayslipEmpId, toast,
      }}
    >
      {children}
      {toastMsg && <div className="toast" role="status" aria-live="polite">{toastMsg}</div>}
    </Ctx.Provider>
  );
}

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

export function logAndUpdate(
  d: CompanyData,
  action: CompanyData['audit'][number]['action'],
  ref: string,
  detail: string
): CompanyData {
  return { ...d, audit: addAudit(d, action, ref, detail) };
}
