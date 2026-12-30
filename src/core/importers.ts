import type { Account, AccountGroup, CompanyData, JournalLine, Voucher, VoucherType } from './types';
import { GROUP_LIST } from './constants';
import { nextAccCode } from './engine';
import { parseCsvNumber, parseCsvRow, r2, uid } from './utils';

const VTYPE_MAP: Record<string, VoucherType> = {
  sales: 'Sales',
  purchase: 'Purchase',
  receipt: 'Receipt',
  payment: 'Payment',
  contra: 'Contra',
  journal: 'Journal',
  'credit note': 'Credit Note',
  'debit note': 'Debit Note',
};

const GROUP_MAP = new Map(GROUP_LIST.map((g) => [g.toLowerCase(), g]));

function mapTallyGroup(parent: string): AccountGroup {
  const key = parent.trim().toLowerCase();
  const exact = GROUP_MAP.get(key);
  if (exact) return exact;
  if (key.includes('debtor')) return 'Sundry Debtors';
  if (key.includes('creditor')) return 'Sundry Creditors';
  if (key.includes('bank') || key.includes('cash')) return 'Bank & Cash';
  if (key.includes('sale')) return 'Sales';
  if (key.includes('purch')) return 'Purchases';
  if (key.includes('dut') || key.includes('tax') || key.includes('gst')) return 'Duties & Taxes';
  if (key.includes('fixed')) return 'Fixed Assets';
  if (key.includes('loan')) return 'Loans';
  if (key.includes('capital')) return 'Capital';
  if (key.includes('direct exp')) return 'Direct Expenses';
  if (key.includes('direct inc')) return 'Direct Income';
  if (key.includes('income')) return 'Indirect Income';
  if (key.includes('asset')) return 'Current Assets';
  if (key.includes('liab')) return 'Current Liabilities';
  return 'Indirect Expenses';
}

const xmlTag = (block: string, tag: string): string => {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  if (!m) return '';
  return m[1]
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
};

const tallyDateToISO = (d: string): string => {
  const s = d.replace(/[^0-9]/g, '');
  if (s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return new Date().toISOString().slice(0, 10);
};

export interface TallyImportResult {
  ledgersAdded: number;
  vouchersAdded: number;
  skipped: number;
  data: CompanyData;
}

/** Parse TallyPrime XML export (<LEDGER> & <VOUCHER>) into Ledgerline CompanyData */
export function importTallyXml(current: CompanyData, xml: string): TallyImportResult {
  const draft: CompanyData = structuredClone(current);
  let ledgersAdded = 0;
  let vouchersAdded = 0;
  let skipped = 0;

  const findAccByName = (name: string): Account | undefined =>
    draft.acc.find((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase());

  const ensureAcc = (name: string, parent = 'Indirect Expenses', gstin = '', openBal = 0): Account => {
    const existing = findAccByName(name);
    if (existing) return existing;
    const grp = mapTallyGroup(parent);
    const acc: Account = {
      code: nextAccCode(draft, grp),
      name: name.trim(),
      group: grp,
      open: openBal,
      meta: gstin ? { gstin: gstin.toUpperCase(), state: gstin.slice(0, 2) } : undefined,
    };
    draft.acc.push(acc);
    ledgersAdded++;
    return acc;
  };

  /* 1. Import Ledgers */
  const ledgerBlocks = xml.match(/<LEDGER[\s>][\s\S]*?<\/LEDGER>/gi) || [];
  for (const blk of ledgerBlocks) {
    const nameAttr = blk.match(/NAME="([^"]+)"/i)?.[1] || '';
    const name = xmlTag(blk, 'NAME') || nameAttr.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    if (!name) continue;
    const gstin = xmlTag(blk, 'PARTYGSTIN');
    const existing = findAccByName(name);
    // In Tally XML, Debit opening is negative, Credit is positive (opposite of our signed convention)
    const rawOpenStr = xmlTag(blk, 'OPENINGBALANCE');
    const rawOpenBase = parseCsvNumber(rawOpenStr.replace(/\s*(dr|cr)\s*$/i, ''));
    const rawOpen = /dr\s*$/i.test(rawOpenStr) ? -Math.abs(rawOpenBase) : /cr\s*$/i.test(rawOpenStr) ? Math.abs(rawOpenBase) : rawOpenBase;
    const signedOpen = r2(-rawOpen);
    if (existing) {
      if (existing.open === 0 && signedOpen !== 0) {
        existing.open = signedOpen;
      }
      if (gstin && !existing.meta?.gstin) {
        existing.meta = { ...(existing.meta || {}), gstin: gstin.toUpperCase(), state: gstin.slice(0, 2) };
      }
      continue;
    }
    const parent = xmlTag(blk, 'PARENT');
    ensureAcc(name, parent, gstin, signedOpen);
  }

  /* 2. Import Vouchers */
  const vchBlocks = xml.match(/<VOUCHER[\s>][\s\S]*?<\/VOUCHER>/gi) || [];
  for (const blk of vchBlocks) {
    const rawType = (xmlTag(blk, 'VOUCHERTYPENAME') || blk.match(/VCHTYPE="([^"]+)"/i)?.[1] || 'Journal').toLowerCase();
    const vType: VoucherType = VTYPE_MAP[rawType] || 'Journal';
    const no = xmlTag(blk, 'VOUCHERNUMBER') || `IMP-${uid('').slice(-5).toUpperCase()}`;
    if (draft.vch.some((v) => v.no === no)) {
      skipped++;
      continue;
    }
    const date = tallyDateToISO(xmlTag(blk, 'DATE'));
    const ref = xmlTag(blk, 'REFERENCE') || no;
    const narr = xmlTag(blk, 'NARRATION') || vType;
    const entryBlocks = blk.match(/<ALLLEDGERENTRIES\.LIST[\s>][\s\S]*?<\/ALLLEDGERENTRIES\.LIST>/gi) || [];
    const lines: JournalLine[] = [];
    let drSum = 0;
    let crSum = 0;

    for (const eb of entryBlocks) {
      const lName = xmlTag(eb, 'LEDGERNAME');
      if (!lName) continue;
      const amt = parseCsvNumber(xmlTag(eb, 'AMOUNT'));
      const deemed = xmlTag(eb, 'ISDEEMEDPOSITIVE').toLowerCase();
      // Tally XML: negative amount / ISDEEMEDPOSITIVE=Yes => Debit; positive => Credit
      const isDr = deemed ? deemed === 'yes' : amt < 0;
      const absAmt = r2(Math.abs(amt));
      if (absAmt <= 0) continue;
      const acc = ensureAcc(lName, 'Indirect Expenses');
      if (isDr) { lines.push([acc.code, absAmt, 0]); drSum += absAmt; }
      else { lines.push([acc.code, 0, absAmt]); crSum += absAmt; }
    }

    if (lines.length < 2 || Math.abs(drSum - crSum) > 0.5) {
      skipped++;
      continue;
    }

    const partyLine = lines.find((l) => {
      const a = draft.acc.find((x) => x.code === l[0]);
      return a && (a.group === 'Sundry Debtors' || a.group === 'Sundry Creditors');
    });

    const voucher: Voucher = {
      no, type: vType, date, ref, party: partyLine?.[0], narr, lines,
    };
    draft.vch.push(voucher);
    vouchersAdded++;
  }

  draft.audit = [
    {
      id: uid('aud'),
      ts: new Date().toISOString(),
      action: 'RESTORE',
      ref: 'TALLY-XML',
      detail: `Imported ${ledgersAdded} ledger(s) and ${vouchersAdded} voucher(s) (${skipped} skipped)`,
    },
    ...draft.audit,
  ];
  return { ledgersAdded, vouchersAdded, skipped, data: draft };
}

/* ── GSTR-2B Reconciliation ────────────────────────────────────── */
export interface Gstr2bPortalRow {
  gstin: string;
  invNo: string;
  date: string;
  taxable: number;
  tax: number;
}

export interface Gstr2bMatchRow {
  status: 'Matched' | 'Mismatch' | 'Books Only' | 'Portal Only';
  gstin: string;
  invNo: string;
  date: string;
  booksTaxable: number;
  booksTax: number;
  portalTaxable: number;
  portalTax: number;
  diff: number;
  vchNo?: string;
}

export function parseGstr2bInput(raw: string): Gstr2bPortalRow[] {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const json = JSON.parse(trimmed);
    const out: Gstr2bPortalRow[] = [];
    // Support official GSTR-2B JSON ({ data: { docdata: { b2b: [...] } } }) or simplified array
    const b2bList = json?.data?.docdata?.b2b || json?.b2b || (Array.isArray(json) ? json : []);
    for (const sup of b2bList) {
      if (Array.isArray(sup?.inv)) {
        const ctin = String(sup.ctin || '').toUpperCase();
        for (const inv of sup.inv) {
          const items = inv.items || inv.itms || [];
          const txval = r2(items.reduce((s: number, it: Record<string, unknown>) => s + parseCsvNumber(it.txval), 0));
          const tax = r2(items.reduce((s: number, it: Record<string, unknown>) => s + parseCsvNumber(it.igst || it.iamt) + parseCsvNumber(it.cgst || it.camt) + parseCsvNumber(it.sgst || it.samt), 0));
          out.push({ gstin: ctin, invNo: String(inv.inum || ''), date: String(inv.dt || inv.idt || ''), taxable: txval, tax });
        }
      } else {
        out.push({
          gstin: String(sup.gstin || sup.ctin || '').toUpperCase(),
          invNo: String(sup.invNo || sup.inum || ''),
          date: String(sup.date || sup.dt || ''),
          taxable: r2(parseCsvNumber(sup.taxable || sup.txval)),
          tax: r2(parseCsvNumber(sup.tax)),
        });
      }
    }
    return out;
  }

  // CSV fallback: gstin,invNo,date,taxable,tax
  const lines = trimmed.split(/\r?\n/).slice(1).filter((l) => l.trim());
  return lines.map((line) => {
    const cols = parseCsvRow(line);
    return {
      gstin: (cols[0] || '').toUpperCase(),
      invNo: cols[1] || '',
      date: cols[2] || '',
      taxable: r2(parseCsvNumber(cols[3])),
      tax: r2(parseCsvNumber(cols[4])),
    };
  }).filter((r) => r.invNo);
}

export function reconcileGstr2b(data: CompanyData, portalRows: Gstr2bPortalRow[], from = '', to = ''): Gstr2bMatchRow[] {
  const norm = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const books = data.vch
    .filter((v) => v.type === 'Purchase' && (!from || v.date >= from) && (!to || v.date <= to))
    .map((v) => {
      const party = data.acc.find((a) => a.code === v.party);
      const taxable = r2((v.items || []).reduce((s, i) => s + i.amount, 0));
      const tax = r2((v.items || []).reduce((s, i) => s + i.tax, 0));
      return { v, gstin: (party?.meta?.gstin || '').toUpperCase(), invNo: v.ref || v.no, taxable, tax };
    });

  const usedPortal = new Set<number>();
  const rows: Gstr2bMatchRow[] = [];

  for (const b of books) {
    const idx = portalRows.findIndex((p, i) =>
      !usedPortal.has(i) && norm(p.invNo) === norm(b.invNo) && (!p.gstin || !b.gstin || p.gstin === b.gstin)
    );
    if (idx < 0) {
      rows.push({ status: 'Books Only', gstin: b.gstin, invNo: b.invNo, date: b.v.date, booksTaxable: b.taxable, booksTax: b.tax, portalTaxable: 0, portalTax: 0, diff: r2(b.tax), vchNo: b.v.no });
      continue;
    }
    usedPortal.add(idx);
    const p = portalRows[idx];
    const diff = r2(Math.abs(b.tax - p.tax) + Math.abs(b.taxable - p.taxable));
    rows.push({
      status: diff <= 1 ? 'Matched' : 'Mismatch',
      gstin: b.gstin || p.gstin, invNo: b.invNo, date: b.v.date,
      booksTaxable: b.taxable, booksTax: b.tax, portalTaxable: p.taxable, portalTax: p.tax,
      diff: r2(b.tax - p.tax), vchNo: b.v.no,
    });
  }

  portalRows.forEach((p, i) => {
    if (usedPortal.has(i)) return;
    rows.push({ status: 'Portal Only', gstin: p.gstin, invNo: p.invNo, date: p.date, booksTaxable: 0, booksTax: 0, portalTaxable: p.taxable, portalTax: p.tax, diff: r2(-p.tax) });
  });

  return rows;
}
