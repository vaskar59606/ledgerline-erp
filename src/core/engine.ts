import { DR_GROUPS, GROUPS, VTYPE_META } from './constants';
import type {
  Account, AccountGroup, AuditEntry, CompanyData, JournalLine,
  PayrollState, Voucher, VoucherType,
} from './types';
import { addDays, daysBetween, fyBounds, inRange, isServiceItem, r2, todayISO, uid } from './utils';

/* ── Account Helpers ───────────────────────────────────────────── */
export const accBy = (d: CompanyData, code?: string): Account | undefined =>
  code ? d.acc.find((a) => a.code === code) : undefined;

export const accName = (d: CompanyData, code?: string): string =>
  accBy(d, code)?.name || code || '—';

export const isBankCash = (a: Account): boolean => a.group === 'Bank & Cash';

export const nextAccCode = (d: CompanyData, group: AccountGroup): string => {
  const baseMap: Record<AccountGroup, number> = {
    'Bank & Cash': 1000, 'Sundry Debtors': 1100, 'Current Assets': 1200, 'Fixed Assets': 1500,
    'Sundry Creditors': 2000, 'Duties & Taxes': 2150, 'Loans': 2200, 'Current Liabilities': 2350,
    'Capital': 3000, 'Sales': 4000, 'Direct Income': 4100, 'Indirect Income': 4200,
    'Purchases': 5000, 'Direct Expenses': 5100, 'Indirect Expenses': 5200,
  };
  const base = baseMap[group] ?? 6000;
  let max = base;
  d.acc.forEach((a) => {
    const n = Number(a.code);
    if (n >= base && n < base + 99 && n > max) max = n;
  });
  return String(max + 1);
};

export const nextVchNo = (d: CompanyData, prefix: string): string => {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 0;
  d.vch.forEach((v) => {
    const m = v.no.match(re);
    if (m && Number(m[1]) > max) max = Number(m[1]);
  });
  d.orders.forEach((o) => {
    const m = o.no.match(re);
    if (m && Number(m[1]) > max) max = Number(m[1]);
  });
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
};

export const addAudit = (
  d: CompanyData,
  action: AuditEntry['action'],
  ref: string,
  detail: string
): AuditEntry[] => {
  const entry: AuditEntry = { id: uid('aud'), ts: new Date().toISOString(), action, ref, detail };
  return [entry, ...d.audit].slice(0, 600);
};

/* ── Double-Entry Verification ─────────────────────────────────── */
export function verifyLines(d: CompanyData, lines: JournalLine[]): string | null {
  if (!lines.length) return 'Voucher has no accounting entries.';
  if (lines.some((l) => !l[0] || !accBy(d, l[0]))) return 'One or more ledger accounts do not exist.';
  const dr = r2(lines.reduce((s, l) => s + (Number(l[1]) || 0), 0));
  const cr = r2(lines.reduce((s, l) => s + (Number(l[2]) || 0), 0));
  if (dr <= 0) return 'Voucher total must be greater than zero.';
  if (Math.abs(dr - cr) > 0.01) return `Out of balance: Dr ${dr.toFixed(2)} vs Cr ${cr.toFixed(2)}`;
  return null;
}

/* ── Signed Balance (Dr +, Cr −) ───────────────────────────────── */
export function accBal(d: CompanyData, code: string, asOn = ''): number {
  const a = accBy(d, code);
  if (!a) return 0;
  let b = Number(a.open) || 0;
  for (const v of d.vch) {
    if (asOn && v.date > asOn) continue;
    for (const l of v.lines) {
      if (l[0] === code) b += l[1] - l[2];
    }
  }
  return r2(b);
}

export function accMove(d: CompanyData, code: string, from = '', to = ''): { dr: number; cr: number } {
  let dr = 0;
  let cr = 0;
  for (const v of d.vch) {
    if (!inRange(v.date, from, to)) continue;
    for (const l of v.lines) {
      if (l[0] === code) {
        dr += l[1];
        cr += l[2];
      }
    }
  }
  return { dr: r2(dr), cr: r2(cr) };
}

/* ── Trial Balance ─────────────────────────────────────────────── */
export interface TrialBalanceRow {
  acc: Account;
  open: number;
  dr: number;
  cr: number;
  close: number;
}
export function trialBalance(d: CompanyData, from = '', to = '') {
  let totDr = 0;
  let totCr = 0;
  let openDiff = 0;
  const rows: TrialBalanceRow[] = [];
  for (const a of d.acc) {
    openDiff += Number(a.open) || 0;
    const ob = from ? accBal(d, a.code, addDays(from, -1)) : Number(a.open) || 0;
    const mv = accMove(d, a.code, from, to);
    const cl = r2(ob + mv.dr - mv.cr);
    if (Math.abs(ob) > 0.004 || mv.dr > 0.004 || mv.cr > 0.004 || Math.abs(cl) > 0.004) {
      if (cl > 0) totDr += cl;
      else totCr -= cl;
      rows.push({ acc: a, open: ob, dr: mv.dr, cr: mv.cr, close: cl });
    }
  }
  return { rows, totDr: r2(totDr), totCr: r2(totCr), diff: r2(totDr - totCr), openDiff: r2(openDiff) };
}

/* ── Profit & Loss (Trading + P&L) ─────────────────────────────── */
export interface LedgerAmount { acc: Account; val: number }
export function profitAndLoss(d: CompanyData, from = '', to = '') {
  const collect = (side: string): LedgerAmount[] =>
    d.acc
      .filter((a) => GROUPS[a.group].side === side)
      .map((a) => {
        const mv = accMove(d, a.code, from, to);
        const val = GROUPS[a.group].bal === 'cr' ? r2(mv.cr - mv.dr) : r2(mv.dr - mv.cr);
        return { acc: a, val };
      })
      .filter((r) => Math.abs(r.val) > 0.004);

  const sales = collect('trading_cr');
  const purch = collect('trading_dr');
  const indInc = collect('pl_cr');
  const indExp = collect('pl_dr');
  const totSales = r2(sales.reduce((s, r) => s + r.val, 0));
  const totPurch = r2(purch.reduce((s, r) => s + r.val, 0));
  const grossProfit = r2(totSales - totPurch);
  const totIndInc = r2(indInc.reduce((s, r) => s + r.val, 0));
  const totIndExp = r2(indExp.reduce((s, r) => s + r.val, 0));
  const netProfit = r2(grossProfit + totIndInc - totIndExp);
  return { sales, purch, indInc, indExp, totSales, totPurch, grossProfit, totIndInc, totIndExp, netProfit };
}

/* ── Balance Sheet ─────────────────────────────────────────────── */
export function balanceSheet(d: CompanyData, asOn = '') {
  const liabGroups: AccountGroup[] = ['Capital', 'Loans', 'Sundry Creditors', 'Current Liabilities', 'Duties & Taxes'];
  const assetGroups: AccountGroup[] = ['Fixed Assets', 'Current Assets', 'Sundry Debtors', 'Bank & Cash'];
  const build = (groups: AccountGroup[], wantCr: boolean) =>
    groups.map((group) => {
      const items = d.acc
        .filter((a) => a.group === group)
        .map((a) => {
          const b = accBal(d, a.code, asOn);
          return { acc: a, val: wantCr ? r2(-b) : r2(b) };
        })
        .filter((r) => Math.abs(r.val) > 0.004);
      return { group, items, total: r2(items.reduce((s, r) => s + r.val, 0)) };
    });

  const fb = fyBounds(d.co.fy);
  const np = profitAndLoss(d, fb.from, asOn).netProfit;
  const liabs = build(liabGroups, true);
  const assets = build(assetGroups, false);
  const totLiab = r2(liabs.reduce((s, g) => s + g.total, 0) + np);
  const totAsset = r2(assets.reduce((s, g) => s + g.total, 0));
  return { liabs, assets, np, totLiab, totAsset, diff: r2(totAsset - totLiab) };
}

/* ── Ratio Analysis & Cash Flow ────────────────────────────────── */
export function computeRatios(d: CompanyData, from = '', to = '') {
  const bs = balanceSheet(d, to);
  const pl = profitAndLoss(d, from, to);
  const grpVal = (list: { group: AccountGroup; total: number }[], g: AccountGroup) =>
    list.find((x) => x.group === g)?.total ?? 0;

  const bankCash = grpVal(bs.assets, 'Bank & Cash');
  const debtors = grpVal(bs.assets, 'Sundry Debtors');
  const curAssetsOther = grpVal(bs.assets, 'Current Assets');
  const curAssets = r2(bankCash + debtors + curAssetsOther);

  const creditors = grpVal(bs.liabs, 'Sundry Creditors');
  const curLiabOther = grpVal(bs.liabs, 'Current Liabilities');
  const duties = grpVal(bs.liabs, 'Duties & Taxes');
  const curLiab = r2(creditors + curLiabOther + Math.max(duties, 0));

  const loans = grpVal(bs.liabs, 'Loans');
  const equity = r2(grpVal(bs.liabs, 'Capital') + pl.netProfit);
  const days = from && to ? Math.max(daysBetween(from, to), 1) : 365;

  return {
    currentRatio: curLiab > 0 ? r2(curAssets / curLiab) : null,
    quickRatio: curLiab > 0 ? r2((bankCash + debtors) / curLiab) : null,
    workingCapital: r2(curAssets - curLiab),
    grossMargin: pl.totSales > 0 ? r2((pl.grossProfit / pl.totSales) * 100) : 0,
    netMargin: pl.totSales > 0 ? r2((pl.netProfit / pl.totSales) * 100) : 0,
    debtToEquity: equity > 0 ? r2(loans / equity) : null,
    receivableDays: pl.totSales > 0 ? Math.round((debtors / pl.totSales) * days) : 0,
    payableDays: pl.totPurch > 0 ? Math.round((creditors / pl.totPurch) * days) : 0,
    curAssets,
    curLiab,
    equity,
    loans,
    cashFlow: computeCashFlowSummary(d, from, to),
  };
}

export function computeCashFlowSummary(d: CompanyData, from = '', to = '') {
  const bankCodes = new Set(d.acc.filter(isBankCash).map((a) => a.code));
  let inflow = 0;
  let outflow = 0;
  let operating = 0;
  let investing = 0;
  let financing = 0;
  for (const v of d.vch) {
    if (!inRange(v.date, from, to)) continue;
    const bankDelta = r2(v.lines.filter((l) => bankCodes.has(l[0])).reduce((s, l) => s + l[1] - l[2], 0));
    if (Math.abs(bankDelta) < 0.005) continue;
    if (bankDelta > 0) inflow += bankDelta;
    else outflow -= bankDelta;
    const oppGroups = new Set(v.lines.filter((l) => !bankCodes.has(l[0])).map((l) => accBy(d, l[0])?.group));
    if (oppGroups.has('Fixed Assets')) investing += bankDelta;
    else if (oppGroups.has('Capital') || oppGroups.has('Loans')) financing += bankDelta;
    else operating += bankDelta;
  }
  return {
    inflow: r2(inflow),
    outflow: r2(outflow),
    net: r2(inflow - outflow),
    operating: r2(operating),
    investing: r2(investing),
    financing: r2(financing),
  };
}

/* ── Split GST Engine (GSTR-3B / GSTR-1 / HSN) ─────────────────── */
export interface HsnRow {
  hsn: string;
  uom: string;
  gst: number;
  qty: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}
export function gstSummary(d: CompanyData, from = '', to = '') {
  const out = { b2b: 0, b2c: 0, cgst: 0, sgst: 0, igst: 0, taxable: 0, cnt: 0 };
  const itc = { cgst: 0, sgst: 0, igst: 0, taxable: 0, cnt: 0 };
  const hsnMap: Record<string, HsnRow> = {};
  const b2bDocs: Voucher[] = [];
  const b2cDocs: Voucher[] = [];
  const cdnDocs: Voucher[] = [];

  for (const v of d.vch) {
    if (!inRange(v.date, from, to)) continue;
    if (!['Sales', 'Purchase', 'Credit Note', 'Debit Note'].includes(v.type)) continue;
    const isOut = v.type === 'Sales' || v.type === 'Credit Note';
    const vTaxable = r2((v.items || []).reduce((s, i) => s + i.amount, 0));
    const vTax = r2((v.items || []).reduce((s, i) => s + i.tax, 0));
    const party = accBy(d, v.party);
    const hasGstin = Boolean(party?.meta?.gstin);

    if (isOut) {
      const sign = v.type === 'Sales' ? 1 : -1;
      out.cnt++;
      out.taxable = r2(out.taxable + sign * vTaxable);
      if (v.type === 'Credit Note') cdnDocs.push(v);
      else if (hasGstin) { out.b2b = r2(out.b2b + vTaxable); b2bDocs.push(v); }
      else { out.b2c = r2(out.b2c + vTaxable); b2cDocs.push(v); }
      if (v.taxMode === 'INTER') out.igst = r2(out.igst + sign * vTax);
      else if (v.taxMode === 'INTRA') {
        const h1 = r2(vTax / 2);
        out.cgst = r2(out.cgst + sign * h1);
        out.sgst = r2(out.sgst + sign * r2(vTax - h1));
      }
      for (const i of v.items || []) {
        const key = `${i.hsn || 'NA'}|${i.gst}`;
        const h = (hsnMap[key] ||= { hsn: i.hsn || 'NA', uom: i.uom || 'Nos', gst: i.gst, qty: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 });
        h.qty = r2(h.qty + sign * i.qty);
        h.taxable = r2(h.taxable + sign * i.amount);
        if (v.taxMode === 'INTER') h.igst = r2(h.igst + sign * i.tax);
        else if (v.taxMode === 'INTRA') {
          const h1 = r2(i.tax / 2);
          h.cgst = r2(h.cgst + sign * h1);
          h.sgst = r2(h.sgst + sign * r2(i.tax - h1));
        }
      }
    } else {
      const sign = v.type === 'Purchase' ? 1 : -1;
      itc.cnt++;
      itc.taxable = r2(itc.taxable + sign * vTaxable);
      if (v.taxMode === 'INTER') itc.igst = r2(itc.igst + sign * vTax);
      else if (v.taxMode === 'INTRA') {
        const h1 = r2(vTax / 2);
        itc.cgst = r2(itc.cgst + sign * h1);
        itc.sgst = r2(itc.sgst + sign * r2(vTax - h1));
      }
    }
  }

  return {
    out,
    itc,
    net: {
      cgst: r2(out.cgst - itc.cgst),
      sgst: r2(out.sgst - itc.sgst),
      igst: r2(out.igst - itc.igst),
      total: r2(out.cgst + out.sgst + out.igst - (itc.cgst + itc.sgst + itc.igst)),
    },
    hsn: Object.values(hsnMap).sort((a, b) => a.hsn.localeCompare(b.hsn)),
    b2bDocs,
    b2cDocs,
    cdnDocs,
  };
}

/* ── Bill-wise Outstanding & Ageing ────────────────────────────── */
export function billPartyAmount(v: Voucher): number {
  if (!v.party) return 0;
  const ln = v.lines.find((l) => l[0] === v.party);
  return ln ? r2(Math.max(ln[1], ln[2])) : 0;
}

export function billSettled(d: CompanyData, vchNo: string): number {
  let s = 0;
  for (const v of d.vch) {
    for (const r of v.billRefs || []) {
      if (r.vchNo === vchNo) s += Number(r.amt) || 0;
    }
  }
  return r2(s);
}

export type BillStatus = 'Paid' | 'Partial' | 'Overdue' | 'Pending' | 'Posted';
export function billStatus(d: CompanyData, v: Voucher, asOn = todayISO()): BillStatus {
  if (v.type !== 'Sales' && v.type !== 'Purchase') return 'Posted';
  const tot = billPartyAmount(v);
  const set = billSettled(d, v.no);
  const pend = r2(tot - set);
  if (pend <= 0.01) return 'Paid';
  if (v.dueDate && v.dueDate < asOn) return 'Overdue';
  if (set > 0.01) return 'Partial';
  return 'Pending';
}

export function outstandingAgeing(d: CompanyData, kind: 'rec' | 'pay', asOn = todayISO()) {
  const vType: VoucherType = kind === 'rec' ? 'Sales' : 'Purchase';
  const buckets = { cur: 0, d30: 0, d60: 0, d90: 0, d90p: 0 };
  const bills: {
    v: Voucher; total: number; settled: number; pending: number;
    due: string; overdueDays: number; bkt: keyof typeof buckets;
  }[] = [];
  const partyMap: Record<string, { code: string; name: string; bills: number; total: number; cur: number; d30: number; d60: number; d90: number; d90p: number }> = {};

  for (const v of d.vch) {
    if (v.type !== vType || !v.party) continue;
    const total = billPartyAmount(v);
    const settled = billSettled(d, v.no);
    const pending = r2(total - settled);
    if (pending <= 0.01) continue;
    const due = v.dueDate || v.date;
    const overdueDays = daysBetween(due, asOn);
    const bkt: keyof typeof buckets =
      overdueDays > 90 ? 'd90p' : overdueDays > 60 ? 'd90' : overdueDays > 30 ? 'd60' : overdueDays > 0 ? 'd30' : 'cur';
    buckets[bkt] = r2(buckets[bkt] + pending);
    bills.push({ v, total, settled, pending, due, overdueDays, bkt });
    const p = (partyMap[v.party] ||= { code: v.party, name: accName(d, v.party), bills: 0, total: 0, cur: 0, d30: 0, d60: 0, d90: 0, d90p: 0 });
    p.bills++;
    p.total = r2(p.total + pending);
    p[bkt] = r2(p[bkt] + pending);
  }
  bills.sort((a, b) => a.due.localeCompare(b.due));
  return {
    bills,
    buckets,
    parties: Object.values(partyMap).sort((a, b) => b.total - a.total),
    total: r2(bills.reduce((s, b) => s + b.pending, 0)),
  };
}

/* ── Inventory / Stock Summary (with Godown Filter) ────────────── */
export interface StockMove {
  date: string; no: string; type: VoucherType; party: string;
  godown: string; inQty: number; outQty: number; rate: number; amt: number;
}
export function stockSummary(d: CompanyData, godownFilter = '') {
  const map: Record<string, {
    name: string; hsn: string; uom: string; godown: string; reorder: number;
    openQty: number; openVal: number; inQty: number; inVal: number; outQty: number; outVal: number;
    rate: number; purchaseRate: number; moves: StockMove[];
  }> = {};

  for (const it of d.items) {
    const gd = it.godown || d.godowns[0] || 'Main Warehouse';
    if (godownFilter && gd !== godownFilter) continue;
    map[it.name] = {
      name: it.name, hsn: it.hsn, uom: it.uom, godown: gd, reorder: it.reorder,
      openQty: it.openQty, openVal: r2(it.openQty * it.openRate),
      inQty: 0, inVal: 0, outQty: 0, outVal: 0,
      rate: it.rate, purchaseRate: it.purchaseRate, moves: [],
    };
  }

  const sorted = [...d.vch].sort((a, b) => a.date.localeCompare(b.date));
  for (const v of sorted) {
    if (!['Sales', 'Purchase', 'Credit Note', 'Debit Note'].includes(v.type)) continue;
    for (const li of v.items || []) {
      if (!li.name) continue;
      const gd = li.godown || map[li.name]?.godown || d.godowns[0] || 'Main Warehouse';
      if (godownFilter && gd !== godownFilter) continue;
      const m = (map[li.name] ||= {
        name: li.name, hsn: li.hsn, uom: li.uom || 'Nos', godown: gd, reorder: 0,
        openQty: 0, openVal: 0, inQty: 0, inVal: 0, outQty: 0, outVal: 0,
        rate: li.rate, purchaseRate: li.rate, moves: [],
      });
      const isIn = v.type === 'Purchase' || v.type === 'Credit Note';
      if (isIn) { m.inQty = r2(m.inQty + li.qty); m.inVal = r2(m.inVal + li.amount); }
      else { m.outQty = r2(m.outQty + li.qty); m.outVal = r2(m.outVal + li.amount); }
      m.moves.push({
        date: v.date, no: v.no, type: v.type, party: accName(d, v.party),
        godown: gd, inQty: isIn ? li.qty : 0, outQty: isIn ? 0 : li.qty, rate: li.rate, amt: li.amount,
      });
    }
  }

  return Object.values(map).map((m) => {
    const isSvc = isServiceItem(m.hsn);
    const closeQty = r2(m.openQty + m.inQty - m.outQty);
    const totalInQty = m.openQty + m.inQty;
    const avgRate = totalInQty > 0 ? r2((m.openVal + m.inVal) / totalInQty) : r2(m.purchaseRate || m.rate);
    const closeVal = isSvc ? 0 : r2(Math.max(closeQty, 0) * avgRate);
    const low = !isSvc && m.reorder > 0 && closeQty <= m.reorder;
    return { ...m, isSvc, closeQty, avgRate, closeVal, low };
  });
}

/* ── Bank Reconciliation (BRS) ─────────────────────────────────── */
export const getClearedDate = (v: Voucher, bankCode: string): string =>
  v.bankMeta?.clearedByAcc?.[bankCode] ?? v.bankMeta?.clearedDate ?? '';

export function bankReconciliation(d: CompanyData, bankCode: string, asOf = '') {
  const bookBal = accBal(d, bankCode, asOf);
  let unclearedDr = 0;
  let unclearedCr = 0;
  let reconciledCnt = 0;
  let pendingCnt = 0;
  const txns: {
    v: Voucher;
    dr: number;
    cr: number;
    cleared: boolean;
    clearedDate: string;
    clearedAfterAsOf: boolean;
  }[] = [];

  for (const v of d.vch) {
    if (asOf && v.date > asOf) continue;
    for (const l of v.lines) {
      if (l[0] !== bankCode) continue;
      const dr = r2(l[1]);
      const cr = r2(l[2]);
      const clearedDate = getClearedDate(v, bankCode);
      const clearedAfterAsOf = Boolean(asOf && clearedDate && clearedDate > asOf);
      const cleared = Boolean(clearedDate) && !clearedAfterAsOf;
      if (cleared) {
        reconciledCnt++;
      } else {
        pendingCnt++;
        unclearedDr += dr;
        unclearedCr += cr;
      }
      txns.push({ v, dr, cr, cleared, clearedDate, clearedAfterAsOf });
    }
  }
  txns.sort((a, b) => b.v.date.localeCompare(a.v.date) || b.v.no.localeCompare(a.v.no));
  return {
    bookBal,
    unclearedDr: r2(unclearedDr),
    unclearedCr: r2(unclearedCr),
    bankBal: r2(bookBal - unclearedDr + unclearedCr),
    reconciledCnt,
    pendingCnt,
    txns,
  };
}

/* ── TDS Register ──────────────────────────────────────────────── */
export function tdsRegister(d: CompanyData, from = '', to = '') {
  const rows: { v: Voucher; kind: 'Deducted' | 'Deposited'; sec: string; base: number; rate: number; amt: number }[] = [];
  const secMap: Record<string, { sec: string; cnt: number; base: number; amt: number }> = {};
  let deducted = 0;
  let deposited = 0;

  for (const v of d.vch) {
    if (!inRange(v.date, from, to)) continue;
    const ln = v.lines.find((l) => l[0] === '2340');
    if (!ln) continue;
    if (ln[2] > 0) {
      deducted += ln[2];
      const sec = v.tds?.sec || 'Other';
      const b = (secMap[sec] ||= { sec, cnt: 0, base: 0, amt: 0 });
      b.cnt++;
      b.base = r2(b.base + (v.tds?.base || 0));
      b.amt = r2(b.amt + ln[2]);
      rows.push({ v, kind: 'Deducted', sec, base: v.tds?.base || 0, rate: v.tds?.rate || 0, amt: ln[2] });
    }
    if (ln[1] > 0) {
      deposited += ln[1];
      rows.push({ v, kind: 'Deposited', sec: 'Challan', base: 0, rate: 0, amt: ln[1] });
    }
  }
  return { rows, bySec: Object.values(secMap), deducted: r2(deducted), deposited: r2(deposited), payable: r2(-accBal(d, '2340')) };
}

/* ── Payroll Engine (India: PF + Er PF, ESI + Er ESI, PT) ──────── */
export const ptaxSlab = (gross: number): number => (gross <= 10000 ? 0 : gross <= 15000 ? 150 : 200);

export function monthDays(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate() || 30;
}

export function calcEmployeePay(e: CompanyData['emp'][number], ps: PayrollState) {
  const d = monthDays(ps.month);
  const lop = Math.min(Math.max(Number(ps.lop[e.id]) || 0, 0), d);
  const ot = Math.max(Number(ps.ot[e.id]) || 0, 0);
  const present = Math.max(d - lop, 0);
  const pr = (x: number) => ((Number(x) || 0) / d) * present;
  const basic = pr(e.basic);
  const da = pr(e.da);
  const hra = pr(e.hra);
  const other = pr(e.other);
  const otAmt = ((Number(e.basic) || 0) / (ps.stdHrs || 208)) * (ps.otMult || 2) * ot;
  const gross = Math.round(basic + da + hra + other + otAmt);
  const pfWage = basic + da;
  const pfEmp = pfWage > 15000 ? 1800 : Math.round(pfWage * 0.12);
  const pfEr = pfEmp;
  const esiElig = gross <= 21000;
  const esiEmp = esiElig ? Math.round(gross * 0.0075) : 0;
  const esiEr = esiElig ? Math.round(gross * 0.0325) : 0;
  const pt = ptaxSlab(gross);
  return {
    days: d, present, lop, otHrs: ot,
    basic: Math.round(basic), da: Math.round(da), hra: Math.round(hra), other: Math.round(other),
    otAmt: Math.round(otAmt), gross, pfEmp, pfEr, esiEmp, esiEr, pt, net: gross - pfEmp - esiEmp - pt,
  };
}

/* ── Voucher Total Helper ──────────────────────────────────────── */
export const voucherTotal = (v: Voucher): number =>
  r2(v.lines.reduce((s, l) => s + l[1], 0));

export const voucherDisplayPrefix = (t: VoucherType): string => VTYPE_META[t].pf;

/* ── Financial Year Rollover (Create Next FY Books) ────────────── */
export function rolloverFinancialYear(d: CompanyData): CompanyData {
  const fb = fyBounds(d.co.fy);
  const nextStart = fb.startYear + 1;
  const nextFy = `${nextStart}-${String(nextStart + 1).slice(2)}`;
  const pl = profitAndLoss(d, fb.from, fb.to);
  const stock = stockSummary(d);
  const stockMap = new Map(stock.map((s) => [s.name, s]));

  const nextAcc: Account[] = d.acc.map((a) => {
    const isBS = ['A', 'L', 'E'].includes(GROUPS[a.group].nat);
    if (!isBS) return { ...a, open: 0 };
    let open = accBal(d, a.code, fb.to);
    if (a.code === '3001') {
      // Transfer Net Profit (credit −) or Net Loss (debit +) to Capital Account
      open = r2(open - pl.netProfit);
    }
    return { ...a, open };
  });

  const nextItems = d.items.map((it) => {
    const s = stockMap.get(it.name);
    return {
      ...it,
      openQty: s && !s.isSvc ? Math.max(s.closeQty, 0) : it.openQty,
      openRate: s && !s.isSvc ? s.avgRate : it.openRate,
    };
  });

  const rolled: CompanyData = {
    ...d,
    id: uid('co'),
    updatedAt: new Date().toISOString(),
    co: { ...d.co, fy: nextFy, sample: false },
    acc: nextAcc,
    items: nextItems,
    vch: [],
    orders: d.orders.filter((o) => o.status === 'Open').map((o) => ({ ...o })),
    audit: [
      {
        id: uid('aud'),
        ts: new Date().toISOString(),
        action: 'FY_ROLLOVER',
        ref: nextFy,
        detail: `Rolled over from FY ${d.co.fy}. Net Profit ${r2(pl.netProfit)} transferred to Capital (3001).`,
      },
    ],
  };

  // Sanity guard: if Capital opening balance adjustment left tiny float rounding, keep clean
  const sumOpen = r2(rolled.acc.reduce((s, a) => s + a.open, 0));
  if (Math.abs(sumOpen) > 0 && Math.abs(sumOpen) <= 0.1) {
    const cap = rolled.acc.find((a) => a.code === '3001');
    if (cap) cap.open = r2(cap.open - sumOpen);
  }
  return rolled;
}

export const isDebitGroup = (g: AccountGroup): boolean => DR_GROUPS.includes(g);
