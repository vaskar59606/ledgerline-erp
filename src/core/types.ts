export type AccountGroup =
  | 'Bank & Cash'
  | 'Sundry Debtors'
  | 'Current Assets'
  | 'Fixed Assets'
  | 'Capital'
  | 'Loans'
  | 'Sundry Creditors'
  | 'Current Liabilities'
  | 'Duties & Taxes'
  | 'Sales'
  | 'Direct Income'
  | 'Indirect Income'
  | 'Purchases'
  | 'Direct Expenses'
  | 'Indirect Expenses';

export type VoucherType =
  | 'Sales'
  | 'Purchase'
  | 'Credit Note'
  | 'Debit Note'
  | 'Receipt'
  | 'Payment'
  | 'Contra'
  | 'Journal'
  | 'Payroll';

export type TaxMode = 'INTRA' | 'INTER' | 'NONE';

export type OrderType = 'PO' | 'Quotation' | 'Delivery Note';
export type OrderStatus = 'Open' | 'Converted' | 'Closed';

export interface AccountMeta {
  gstin?: string;
  pan?: string;
  state?: string;
  phone?: string;
  email?: string;
  address?: string;
  creditDays?: number;
  bankAcc?: string;
  ifsc?: string;
}

export interface Account {
  code: string;
  name: string;
  group: AccountGroup;
  /** Signed opening balance: Debit positive (+), Credit negative (−) */
  open: number;
  system?: boolean;
  meta?: AccountMeta;
}

export interface Item {
  id: string;
  name: string;
  sku?: string;
  hsn: string;
  uom: string;
  rate: number;
  purchaseRate: number;
  gst: number;
  openQty: number;
  openRate: number;
  reorder: number;
  godown?: string;
  batchNo?: string;
  expiryDate?: string;
}

export interface VoucherItemLine {
  name: string;
  hsn: string;
  qty: number;
  uom: string;
  rate: number;
  disc: number;
  gst: number;
  amount: number;
  tax: number;
  godown?: string;
  batchNo?: string;
  expiryDate?: string;
}

export interface TdsInfo {
  sec: string;
  rate: number;
  base: number;
  amt: number;
  acc: string;
}

export interface BillRef {
  vchNo: string;
  amt: number;
  type: 'Agst Ref' | 'Advance' | 'On Account';
}

export interface BankMeta {
  acc?: string;
  mode?: 'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'Cheque' | 'Cash' | 'Card';
  instNo?: string;
  instDate?: string;
  clearedDate?: string;
  /** Per-bank clearance dates for multi-bank contra transfers */
  clearedByAcc?: Record<string, string>;
}

/** [accountCode, debit, credit] */
export type JournalLine = [string, number, number];

export interface Voucher {
  no: string;
  type: VoucherType;
  date: string;
  dueDate?: string;
  ref?: string;
  party?: string;
  pos?: string;
  taxMode?: TaxMode;
  rcm?: boolean;
  items?: VoucherItemLine[];
  tds?: TdsInfo | null;
  billRefs?: BillRef[];
  bankMeta?: BankMeta;
  narr: string;
  lines: JournalLine[];
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderDoc {
  no: string;
  kind: OrderType;
  date: string;
  expDate?: string;
  party: string;
  status: OrderStatus;
  linkedVchNo?: string;
  items: { name: string; hsn: string; qty: number; uom: string; rate: number; disc?: number; gst: number }[];
  notes?: string;
}

export interface Employee {
  id: string;
  name: string;
  dept: string;
  designation?: string;
  basic: number;
  da: number;
  hra: number;
  other: number;
  bank: string;
  ifsc: string;
  pan?: string;
  uan?: string;
}

export interface PayrollState {
  month: string;
  lop: Record<string, number>;
  ot: Record<string, number>;
  stdHrs: number;
  otMult: number;
}

export interface AuditEntry {
  id: string;
  ts: string;
  action: 'CREATE' | 'EDIT' | 'DELETE' | 'BRS' | 'FY_ROLLOVER' | 'COMPANY' | 'RESTORE' | 'INIT';
  ref: string;
  detail: string;
}

export interface CompanyProfile {
  name: string;
  fy: string;
  gstin: string;
  pan: string;
  state: string;
  address: string;
  phone: string;
  email: string;
  bankName: string;
  bankAcc: string;
  bankIfsc: string;
  upiId: string;
  terms: string;
  sample?: boolean;
}

export interface CompanyData {
  id: string;
  updatedAt: string;
  co: CompanyProfile;
  acc: Account[];
  items: Item[];
  godowns: string[];
  vch: Voucher[];
  orders: OrderDoc[];
  emp: Employee[];
  ps: PayrollState;
  audit: AuditEntry[];
}

export type PeriodMode = 'FY' | 'Q' | 'M' | 'ALL' | 'CUSTOM';

export interface PeriodFilter {
  mode: PeriodMode;
  from: string;
  to: string;
}

export type RouteId =
  | 'hub'
  | 'dash'
  | 'day'
  | 'inv'
  | 'bills'
  | 'cn'
  | 'dn'
  | 'jv'
  | 'vch'
  | 'out-rec'
  | 'out-pay'
  | 'cust'
  | 'vend'
  | 'orders'
  | 'order-new'
  | 'coa'
  | 'ledger'
  | 'brs'
  | 'stock'
  | 'items'
  | 'tb'
  | 'pl'
  | 'bs'
  | 'ratios'
  | 'gst'
  | 'tds'
  | 'pay'
  | 'audit'
  | 'companies'
  | 'settings';
