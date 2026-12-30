import type { AccountGroup, VoucherType } from './types';

export const STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura',
  '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh',
};

export const TDS_SECS: Record<string, { label: string; rate: number }> = {
  '': { label: 'No TDS', rate: 0 },
  '194C-I': { label: '194C — Contractor (Indiv/HUF) 1%', rate: 1 },
  '194C-C': { label: '194C — Contractor (Company/Firm) 2%', rate: 2 },
  '194J': { label: '194J — Professional / Technical 10%', rate: 10 },
  '194I': { label: '194I — Rent (Land/Building) 10%', rate: 10 },
  '194H': { label: '194H — Commission / Brokerage 5%', rate: 5 },
  '194Q': { label: '194Q — Purchase of Goods 0.1%', rate: 0.1 },
};

export interface GroupInfo {
  nat: 'A' | 'L' | 'E' | 'I' | 'X';
  side: 'asset' | 'liab' | 'trading_cr' | 'trading_dr' | 'pl_cr' | 'pl_dr';
  bal: 'dr' | 'cr';
}

export const GROUPS: Record<AccountGroup, GroupInfo> = {
  'Bank & Cash': { nat: 'A', side: 'asset', bal: 'dr' },
  'Sundry Debtors': { nat: 'A', side: 'asset', bal: 'dr' },
  'Current Assets': { nat: 'A', side: 'asset', bal: 'dr' },
  'Fixed Assets': { nat: 'A', side: 'asset', bal: 'dr' },
  'Capital': { nat: 'E', side: 'liab', bal: 'cr' },
  'Loans': { nat: 'L', side: 'liab', bal: 'cr' },
  'Sundry Creditors': { nat: 'L', side: 'liab', bal: 'cr' },
  'Current Liabilities': { nat: 'L', side: 'liab', bal: 'cr' },
  'Duties & Taxes': { nat: 'L', side: 'liab', bal: 'cr' },
  'Sales': { nat: 'I', side: 'trading_cr', bal: 'cr' },
  'Direct Income': { nat: 'I', side: 'trading_cr', bal: 'cr' },
  'Indirect Income': { nat: 'I', side: 'pl_cr', bal: 'cr' },
  'Purchases': { nat: 'X', side: 'trading_dr', bal: 'dr' },
  'Direct Expenses': { nat: 'X', side: 'trading_dr', bal: 'dr' },
  'Indirect Expenses': { nat: 'X', side: 'pl_dr', bal: 'dr' },
};

export const GROUP_LIST = Object.keys(GROUPS) as AccountGroup[];
export const DR_GROUPS = GROUP_LIST.filter((g) => GROUPS[g].bal === 'dr');

export const SYSTEM_CODES = new Set([
  '1001', '1002', '1200', '1310', '1320', '1330', '1500',
  '2110', '2120', '2130', '2300', '2310', '2320', '2330', '2340',
  '3001', '4001', '5001', '5002', '5007',
]);

export interface VoucherMeta {
  k: string;
  pf: string;
  inv?: boolean;
  bank?: boolean;
  contra?: boolean;
  jv?: boolean;
  dir: 1 | -1;
  lg?: string;
  gr?: AccountGroup;
  pl?: string;
  ls?: string;
  ta?: string;
  ra?: string;
  gst?: 'in' | 'out';
}

export const VTYPE_META: Record<VoucherType, VoucherMeta> = {
  Sales: { k: 'F8', pf: 'SI', inv: true, dir: 1, lg: '4001', gr: 'Sundry Debtors', pl: 'Party A/c (Dr)', ls: 'Sales Ledger (Cr)', gst: 'out' },
  Purchase: { k: 'F9', pf: 'PU', inv: true, dir: -1, lg: '5001', gr: 'Sundry Creditors', pl: 'Party A/c (Cr)', ls: 'Purchase Ledger (Dr)', gst: 'in' },
  'Credit Note': { k: '^F8', pf: 'CN', inv: true, dir: -1, lg: '4001', gr: 'Sundry Debtors', pl: 'Party A/c (Cr)', ls: 'Sales Return Ledger (Dr)', gst: 'out' },
  'Debit Note': { k: '^F9', pf: 'DN', inv: true, dir: 1, lg: '5001', gr: 'Sundry Creditors', pl: 'Party A/c (Dr)', ls: 'Purchase Return Ledger (Cr)', gst: 'in' },
  Receipt: { k: 'F6', pf: 'RC', bank: true, dir: 1, ta: 'Deposit To (Dr)', ra: 'Received From (Cr)' },
  Payment: { k: 'F5', pf: 'PM', bank: true, dir: -1, ta: 'Paid From (Cr)', ra: 'Paid To (Dr)' },
  Contra: { k: 'F4', pf: 'CT', bank: true, contra: true, dir: -1, ta: 'From Account (Cr)', ra: 'To Account (Dr)' },
  Journal: { k: 'F7', pf: 'JV', jv: true, dir: 1 },
  Payroll: { k: '', pf: 'PY', jv: true, dir: 1 },
};

export const ENTRY_VOUCHER_TYPES: VoucherType[] = [
  'Sales', 'Purchase', 'Receipt', 'Payment', 'Contra', 'Journal', 'Credit Note', 'Debit Note',
];
