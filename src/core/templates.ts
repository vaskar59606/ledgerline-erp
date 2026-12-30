import type { CompanyData } from './types';
import { fyBounds, todayISO, uid } from './utils';

export function createBlankCompany(
  name = 'My Business',
  fy = '',
  gstin = '',
  state = '27'
): CompanyData {
  const fb = fyBounds(fy);
  return {
    id: uid('co'),
    updatedAt: new Date().toISOString(),
    co: {
      name,
      fy: fb.label,
      gstin: gstin.toUpperCase(),
      pan: gstin.length >= 12 ? gstin.slice(2, 12).toUpperCase() : '',
      state,
      address: '',
      phone: '',
      email: '',
      bankName: '',
      bankAcc: '',
      bankIfsc: '',
      upiId: '',
      terms: '1. Goods once sold will not be taken back.\n2. Subject to local jurisdiction.\n3. Interest @ 18% p.a. on delayed payments.',
      sample: false,
    },
    godowns: ['Main Warehouse'],
    acc: [
      { code: '1001', name: 'Cash in Hand', group: 'Bank & Cash', open: 0, system: true },
      { code: '1002', name: 'Bank Account', group: 'Bank & Cash', open: 0, system: true },
      { code: '1200', name: 'Inventory / Stock-in-Hand', group: 'Current Assets', open: 0, system: true },
      { code: '1310', name: 'Input CGST', group: 'Duties & Taxes', open: 0, system: true },
      { code: '1320', name: 'Input SGST', group: 'Duties & Taxes', open: 0, system: true },
      { code: '1330', name: 'Input IGST', group: 'Duties & Taxes', open: 0, system: true },
      { code: '1500', name: 'Fixed Assets', group: 'Fixed Assets', open: 0, system: true },
      { code: '2110', name: 'Output CGST', group: 'Duties & Taxes', open: 0, system: true },
      { code: '2120', name: 'Output SGST', group: 'Duties & Taxes', open: 0, system: true },
      { code: '2130', name: 'Output IGST', group: 'Duties & Taxes', open: 0, system: true },
      { code: '2300', name: 'Salary Payable', group: 'Current Liabilities', open: 0, system: true },
      { code: '2310', name: 'PF Payable', group: 'Duties & Taxes', open: 0, system: true },
      { code: '2320', name: 'ESI Payable', group: 'Duties & Taxes', open: 0, system: true },
      { code: '2330', name: 'Professional Tax Payable', group: 'Duties & Taxes', open: 0, system: true },
      { code: '2340', name: 'TDS Payable', group: 'Duties & Taxes', open: 0, system: true },
      { code: '3001', name: 'Capital Account', group: 'Capital', open: 0, system: true },
      { code: '4001', name: 'Sales Accounts', group: 'Sales', open: 0, system: true },
      { code: '4002', name: 'Other Income', group: 'Indirect Income', open: 0 },
      { code: '5001', name: 'Purchase Accounts', group: 'Purchases', open: 0, system: true },
      { code: '5002', name: 'Salaries & Wages', group: 'Indirect Expenses', open: 0, system: true },
      { code: '5003', name: 'Freight & Carriage', group: 'Direct Expenses', open: 0 },
      { code: '5004', name: 'Rent', group: 'Indirect Expenses', open: 0 },
      { code: '5005', name: 'Utilities & Electricity', group: 'Indirect Expenses', open: 0 },
      { code: '5006', name: 'Office & Admin Expenses', group: 'Indirect Expenses', open: 0 },
      { code: '5007', name: 'Employer PF Contribution', group: 'Indirect Expenses', open: 0, system: true },
    ],
    items: [],
    vch: [],
    orders: [],
    emp: [],
    ps: { month: todayISO().slice(0, 7), lop: {}, ot: {}, stdHrs: 208, otMult: 2 },
    audit: [{ id: uid('aud'), ts: new Date().toISOString(), action: 'COMPANY', ref: name, detail: `Created blank company for FY ${fb.label}` }],
  };
}

export function createSampleCompany(): CompanyData {
  const s = createBlankCompany('Acme Industrial Pvt Ltd', '2026-27', '27AABCA1234F1Z5', '27');
  s.id = 'sample_acme_2627';
  s.co.sample = true;
  s.co.pan = 'AABCA1234F';
  s.co.address = 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093';
  s.co.phone = '+91 98200 12345';
  s.co.email = 'accounts@acmeindustrial.in';
  s.co.bankName = 'HDFC Bank, Andheri East';
  s.co.bankAcc = '50200044112233';
  s.co.bankIfsc = 'HDFC0000123';
  s.co.upiId = 'acme@hdfcbank';
  s.godowns = ['Main Warehouse', 'Pune Depot'];

  const setOpen = (code: string, val: number) => {
    const a = s.acc.find((x) => x.code === code);
    if (a) a.open = val;
  };
  /* Exact balanced Opening Trial Balance as on 01-04-2026:
     Dr: 1,80,000 + 14,50,000 + 4,20,000 + 9,50,000 = 30,00,000
     Cr: 5,00,000 + 25,00,000 = 30,00,000 */
  setOpen('1001', 180000);
  const b = s.acc.find((x) => x.code === '1002')!;
  b.name = 'HDFC Bank';
  b.open = 1450000;
  setOpen('1200', 420000);
  setOpen('1500', 950000);
  s.acc.push({ code: '2200', name: 'Term Loan — HDFC', group: 'Loans', open: -500000 });
  setOpen('3001', -2500000);
  s.acc.push(
    { code: '5008', name: 'Depreciation', group: 'Indirect Expenses', open: 0 },
    { code: '1101', name: 'Northwind Traders', group: 'Sundry Debtors', open: 0, meta: { gstin: '27AAACN1122A1Z1', state: '27', phone: '98201 44556', address: 'Lower Parel, Mumbai', creditDays: 30 } },
    { code: '1102', name: 'Orbit Retail LLP', group: 'Sundry Debtors', open: 0, meta: { gstin: '29AABFO5566B1Z8', state: '29', phone: '99001 77889', address: 'Indiranagar, Bengaluru', creditDays: 30 } },
    { code: '1103', name: 'Blue Harbor Foods', group: 'Sundry Debtors', open: 0, meta: { gstin: '27AAECB9900C1Z4', state: '27', phone: '98199 33221', address: 'Vashi, Navi Mumbai', creditDays: 15 } },
    { code: '2001', name: 'Kavya Packaging', group: 'Sundry Creditors', open: 0, meta: { gstin: '27AAACK4411D1Z9', state: '27', phone: '98211 66770', address: 'Thane West, Maharashtra', creditDays: 30 } },
    { code: '2002', name: 'Sharma Logistics', group: 'Sundry Creditors', open: 0, meta: { gstin: '07AABFS8822E1Z2', state: '07', phone: '98110 22334', address: 'Okhla Phase II, New Delhi', creditDays: 15 } },
    { code: '2003', name: 'Desai Tech Consultants', group: 'Sundry Creditors', open: 0, meta: { gstin: '27AABCD3344F1Z6', state: '27', phone: '98204 11990', address: 'Bandra, Mumbai', creditDays: 15 } },
  );

  s.items = [
    { id: 'it1', name: 'Steel Rod 12mm', sku: 'SR-12', hsn: '7214', uom: 'Nos', openQty: 1200, openRate: 55, rate: 68, purchaseRate: 55, gst: 18, reorder: 300, godown: 'Main Warehouse' },
    { id: 'it2', name: 'Packaging Box L', sku: 'PB-L', hsn: '4819', uom: 'Nos', openQty: 2000, openRate: 18, rate: 24, purchaseRate: 18, gst: 12, reorder: 400, godown: 'Pune Depot' },
    { id: 'it3', name: 'Industrial Adhesive', sku: 'IA-50', hsn: '3506', uom: 'Ltr', openQty: 180, openRate: 320, rate: 410, purchaseRate: 320, gst: 18, reorder: 40, godown: 'Main Warehouse' },
    { id: 'it4', name: 'Consulting Service', sku: 'SVC-01', hsn: '9983', uom: 'Hrs', openQty: 0, openRate: 0, rate: 2500, purchaseRate: 0, gst: 18, reorder: 0, godown: 'Main Warehouse' },
  ];

  s.vch = [
    {
      no: 'PU-0001', type: 'Purchase', date: '2026-10-05', dueDate: '2026-11-04', ref: 'KP/26-27/114', party: '2001', pos: '27', taxMode: 'INTRA',
      items: [{ name: 'Packaging Box L', hsn: '4819', qty: 1500, uom: 'Nos', rate: 18, disc: 0, gst: 12, amount: 27000, tax: 3240, godown: 'Pune Depot' }],
      tds: null, billRefs: [], bankMeta: {}, narr: 'Corrugated boxes batch',
      lines: [['5001', 27000, 0], ['1310', 1620, 0], ['1320', 1620, 0], ['2001', 0, 30240]],
    },
    {
      no: 'PU-0002', type: 'Purchase', date: '2026-10-18', dueDate: '2026-11-02', ref: 'SL/DEL/089', party: '2002', pos: '07', taxMode: 'INTER',
      items: [{ name: 'Industrial Adhesive', hsn: '3506', qty: 100, uom: 'Ltr', rate: 320, disc: 0, gst: 18, amount: 32000, tax: 5760, godown: 'Main Warehouse' }],
      tds: { sec: '194C-C', rate: 2, base: 32000, amt: 640, acc: '2340' }, billRefs: [], bankMeta: {}, narr: 'Adhesive drum supply with TDS u/s 194C',
      lines: [['5001', 32000, 0], ['1330', 5760, 0], ['2002', 0, 37120], ['2340', 0, 640]],
    },
    {
      no: 'PU-0003', type: 'Purchase', date: '2026-11-12', dueDate: '2026-11-27', ref: 'DTC/26/41', party: '2003', pos: '27', taxMode: 'INTRA',
      items: [{ name: 'Consulting Service', hsn: '9983', qty: 10, uom: 'Hrs', rate: 2000, disc: 0, gst: 18, amount: 20000, tax: 3600 }],
      tds: { sec: '194J', rate: 10, base: 20000, amt: 2000, acc: '2340' }, billRefs: [], bankMeta: {}, narr: 'ERP implementation advisory',
      lines: [['5006', 20000, 0], ['1310', 1800, 0], ['1320', 1800, 0], ['2003', 0, 21600], ['2340', 0, 2000]],
    },
    {
      no: 'SI-0001', type: 'Sales', date: '2026-10-10', dueDate: '2026-11-09', ref: 'SI-0001', party: '1101', pos: '27', taxMode: 'INTRA',
      items: [
        { name: 'Steel Rod 12mm', hsn: '7214', qty: 1000, uom: 'Nos', rate: 68, disc: 0, gst: 18, amount: 68000, tax: 12240, godown: 'Main Warehouse' },
        { name: 'Packaging Box L', hsn: '4819', qty: 1000, uom: 'Nos', rate: 24, disc: 0, gst: 12, amount: 24000, tax: 2880, godown: 'Pune Depot' },
      ],
      tds: null, billRefs: [], bankMeta: {}, narr: 'Bulk industrial dispatch',
      lines: [['1101', 107120, 0], ['4001', 0, 92000], ['2110', 0, 7560], ['2120', 0, 7560]],
    },
    {
      no: 'SI-0002', type: 'Sales', date: '2026-10-25', dueDate: '2026-11-24', ref: 'SI-0002', party: '1102', pos: '29', taxMode: 'INTER',
      items: [{ name: 'Industrial Adhesive', hsn: '3506', qty: 200, uom: 'Ltr', rate: 410, disc: 5, gst: 18, amount: 77900, tax: 14022, godown: 'Main Warehouse' }],
      tds: null, billRefs: [], bankMeta: {}, narr: 'Inter-state supply to Karnataka',
      lines: [['1102', 91922, 0], ['4001', 0, 77900], ['2130', 0, 14022]],
    },
    {
      no: 'SI-0003', type: 'Sales', date: '2026-11-05', dueDate: '2026-11-20', ref: 'SI-0003', party: '1103', pos: '27', taxMode: 'INTRA',
      items: [
        { name: 'Packaging Box L', hsn: '4819', qty: 2000, uom: 'Nos', rate: 24, disc: 0, gst: 12, amount: 48000, tax: 5760, godown: 'Pune Depot' },
        { name: 'Consulting Service', hsn: '9983', qty: 12, uom: 'Hrs', rate: 2500, disc: 0, gst: 18, amount: 30000, tax: 5400 },
      ],
      tds: null, billRefs: [], bankMeta: {}, narr: 'Food-grade packaging + setup',
      lines: [['1103', 89160, 0], ['4001', 0, 78000], ['2110', 0, 5580], ['2120', 0, 5580]],
    },
    {
      no: 'SI-0004', type: 'Sales', date: '2026-12-10', dueDate: '2027-01-09', ref: 'SI-0004', party: '1101', pos: '27', taxMode: 'INTRA',
      items: [
        { name: 'Steel Rod 12mm', hsn: '7214', qty: 120, uom: 'Nos', rate: 68, disc: 0, gst: 18, amount: 8160, tax: 1468.8, godown: 'Main Warehouse' },
        { name: 'Industrial Adhesive', hsn: '3506', qty: 50, uom: 'Ltr', rate: 410, disc: 0, gst: 18, amount: 20500, tax: 3690, godown: 'Main Warehouse' },
      ],
      tds: null, billRefs: [], bankMeta: {}, narr: 'Repeat December order',
      lines: [['1101', 33818.8, 0], ['4001', 0, 28660], ['2110', 0, 2579.4], ['2120', 0, 2579.4]],
    },
    {
      no: 'CN-0001', type: 'Credit Note', date: '2026-11-10', ref: 'SI-0001', party: '1101', pos: '27', taxMode: 'INTRA',
      items: [{ name: 'Steel Rod 12mm', hsn: '7214', qty: 50, uom: 'Nos', rate: 68, disc: 0, gst: 18, amount: 3400, tax: 612, godown: 'Main Warehouse' }],
      tds: null, billRefs: [{ vchNo: 'SI-0001', amt: 4012, type: 'Agst Ref' }], bankMeta: {}, narr: 'Transit damaged rods returned',
      lines: [['4001', 3400, 0], ['2110', 306, 0], ['2120', 306, 0], ['1101', 0, 4012]],
    },
    {
      no: 'RC-0001', type: 'Receipt', date: '2026-11-01', ref: 'NEFT9981', party: '1101',
      billRefs: [{ vchNo: 'SI-0001', amt: 103108, type: 'Agst Ref' }],
      bankMeta: { acc: '1002', mode: 'NEFT', instNo: 'UTR998122', instDate: '2026-11-01', clearedDate: '2026-11-02' },
      narr: 'Final settlement for SI-0001 (net of CN-0001)',
      lines: [['1002', 103108, 0], ['1101', 0, 103108]],
    },
    {
      no: 'RC-0002', type: 'Receipt', date: '2026-12-18', ref: 'CHQ-4410', party: '1102',
      billRefs: [{ vchNo: 'SI-0002', amt: 50000, type: 'Agst Ref' }],
      bankMeta: { acc: '1002', mode: 'Cheque', instNo: '441029', instDate: '2026-12-18', clearedDate: '' },
      narr: 'Part payment via cheque (pending clearing)',
      lines: [['1002', 50000, 0], ['1102', 0, 50000]],
    },
    {
      no: 'PM-0001', type: 'Payment', date: '2026-11-04', ref: 'IMPS-7741', party: '2001',
      billRefs: [{ vchNo: 'PU-0001', amt: 30240, type: 'Agst Ref' }],
      bankMeta: { acc: '1002', mode: 'IMPS', instNo: 'IMPS774100', instDate: '2026-11-04', clearedDate: '2026-11-04' },
      narr: 'Paid Kavya Packaging against PU-0001',
      lines: [['2001', 30240, 0], ['1002', 0, 30240]],
    },
    {
      no: 'PM-0002', type: 'Payment', date: '2026-12-20', ref: 'CHQ-8821', party: '2002',
      billRefs: [{ vchNo: 'PU-0002', amt: 20000, type: 'Agst Ref' }],
      bankMeta: { acc: '1002', mode: 'Cheque', instNo: '882104', instDate: '2026-12-20', clearedDate: '' },
      narr: 'Part cheque payment (pending clearing)',
      lines: [['2002', 20000, 0], ['1002', 0, 20000]],
    },
    {
      no: 'CT-0001', type: 'Contra', date: '2026-11-15', ref: 'CSH-WD',
      bankMeta: { acc: '1002', mode: 'Cash', instNo: 'SELF', instDate: '2026-11-15', clearedDate: '2026-11-15' },
      narr: 'Cash withdrawn from HDFC for petty cash',
      lines: [['1001', 40000, 0], ['1002', 0, 40000]],
    },
    {
      no: 'JV-0001', type: 'Journal', date: '2026-11-28', ref: 'ECS-RENT',
      bankMeta: { acc: '1002', mode: 'NEFT', instNo: 'ECS-RENT', instDate: '2026-11-28', clearedDate: '2026-11-28' },
      narr: 'Monthly office rent & electricity',
      lines: [['5004', 24000, 0], ['5005', 6500, 0], ['1002', 0, 30500]],
    },
    {
      no: 'JV-0002', type: 'Journal', date: '2026-12-01', ref: 'FRT-01',
      narr: 'Carriage inward paid in cash',
      lines: [['5003', 8200, 0], ['1001', 0, 8200]],
    },
  ];

  s.orders = [
    {
      no: 'PO-0001', kind: 'PO', date: '2026-12-15', expDate: '2027-01-05', party: '2001', status: 'Open',
      items: [{ name: 'Steel Rod 12mm', hsn: '7214', qty: 500, uom: 'Nos', rate: 55, gst: 18 }],
      notes: 'Restock before Q4 production run',
    },
    {
      no: 'QT-0001', kind: 'Quotation', date: '2026-12-22', expDate: '2027-01-10', party: '1103', status: 'Open',
      items: [{ name: 'Packaging Box L', hsn: '4819', qty: 1200, uom: 'Nos', rate: 24, disc: 5, gst: 12 }],
      notes: 'Q4 supply quote valid 20 days',
    },
  ];

  s.emp = [
    { id: 'E001', name: 'Ravi Kumar', dept: 'Production', designation: 'Machine Operator', basic: 9000, da: 1500, hra: 3000, other: 2000, bank: '50100234561', ifsc: 'HDFC0001234' },
    { id: 'E002', name: 'Anita Desai', dept: 'Admin', designation: 'Accounts Executive', basic: 18000, da: 2000, hra: 6000, other: 4000, bank: '50100876540', ifsc: 'HDFC0001234' },
    { id: 'E003', name: 'Imran Sheikh', dept: 'Production', designation: 'Quality Tech', basic: 8500, da: 1000, hra: 2500, other: 1500, bank: '30221145098', ifsc: 'SBIN0004521' },
    { id: 'E004', name: 'Meena Nair', dept: 'Sales', designation: 'Sales Manager', basic: 25000, da: 3000, hra: 10000, other: 7000, bank: '60390045217', ifsc: 'ICIC0002210' },
  ];
  s.ps = {
    month: todayISO().slice(0, 7),
    lop: { E002: 1 },
    ot: { E001: 8, E003: 10 },
    stdHrs: 208,
    otMult: 2,
  };
  s.audit = [{
    id: 'aud_init',
    ts: new Date().toISOString(),
    action: 'INIT',
    ref: 'COMPANY',
    detail: 'Sample company loaded with balanced opening Trial Balance (₹30,00,000.00)',
  }];
  return s;
}
