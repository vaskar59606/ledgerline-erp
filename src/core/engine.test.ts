import { describe, expect, it } from 'vitest';
import { createSampleCompany } from './templates';
import {
  accBal, balanceSheet, bankReconciliation, calcEmployeePay, computeRatios,
  gstSummary, outstandingAgeing, profitAndLoss, rolloverFinancialYear,
  stockSummary, tdsRegister, trialBalance, verifyLines,
} from './engine';
import { buildGstr1Json, buildTallyXml } from './exports';
import { importTallyXml, matchBankStatementRows, parseBankCsv, parseGstr2bInput, reconcileGstr2b } from './importers';
import { createBlankCompany } from './templates';
import { evalCalculator, numToWordsINR, r2 } from './utils';

describe('Ledgerline ERP Accounting Engine', () => {
  const sample = createSampleCompany();

  it('has 100% balanced double-entry vouchers', () => {
    for (const v of sample.vch) {
      expect(verifyLines(sample, v.lines), `Voucher ${v.no}`).toBeNull();
    }
  });

  it('balances Trial Balance opening and closing exactly', () => {
    const tb = trialBalance(sample, '2026-04-01', '2027-03-31');
    expect(tb.openDiff).toBe(0);
    expect(tb.diff).toBe(0);
    expect(tb.totDr).toBe(tb.totCr);
  });

  it('balances Balance Sheet (Assets = Liabilities + Equity + Net Profit)', () => {
    const bs = balanceSheet(sample, '2027-03-31');
    expect(bs.diff).toBe(0);
    expect(bs.totAsset).toBe(bs.totLiab);
  });

  it('computes accurate Profit & Loss figures', () => {
    const pl = profitAndLoss(sample, '2026-04-01', '2027-03-31');
    expect(pl.totSales).toBe(273160);
    expect(pl.totPurch).toBe(67200);
    expect(pl.grossProfit).toBe(205960);
    expect(pl.totIndExp).toBe(50500);
    expect(pl.netProfit).toBe(155460);
  });

  it('matches Split GST Summary exactly against GL tax accounts', () => {
    const g = gstSummary(sample, '2026-04-01', '2027-03-31');
    expect(g.out.cgst).toBe(r2(-accBal(sample, '2110')));
    expect(g.out.sgst).toBe(r2(-accBal(sample, '2120')));
    expect(g.out.igst).toBe(r2(-accBal(sample, '2130')));
    expect(g.itc.cgst).toBe(r2(accBal(sample, '1310')));
    expect(g.itc.sgst).toBe(r2(accBal(sample, '1320')));
    expect(g.itc.igst).toBe(r2(accBal(sample, '1330')));
    expect(g.hsn.length).toBe(4);
  });

  it('matches Bill-wise Receivables & Payables against GL control balances', () => {
    const rec = outstandingAgeing(sample, 'rec', '2026-12-29');
    const pay = outstandingAgeing(sample, 'pay', '2026-12-29');
    const glDr = r2(sample.acc.filter((a) => a.group === 'Sundry Debtors').reduce((s, a) => s + accBal(sample, a.code), 0));
    const glCr = r2(-sample.acc.filter((a) => a.group === 'Sundry Creditors').reduce((s, a) => s + accBal(sample, a.code), 0));
    expect(rec.total).toBe(glDr);
    expect(pay.total).toBe(glCr);
  });

  it('reconciles BRS Book vs Bank balances with only pending cheques uncleared', () => {
    const brs = bankReconciliation(sample, '1002');
    expect(brs.unclearedDr).toBe(50000);
    expect(brs.unclearedCr).toBe(20000);
    expect(brs.bankBal).toBe(r2(brs.bookBal - 50000 + 20000));
  });

  it('matches TDS register payable against GL 2340', () => {
    const tds = tdsRegister(sample, '2026-04-01', '2027-03-31');
    expect(tds.deducted).toBe(2640);
    expect(tds.payable).toBe(2640);
  });

  it('treats SAC 99xx service items cleanly in Stock Summary without negative warnings', () => {
    const list = stockSummary(sample);
    const svc = list.find((x) => x.name === 'Consulting Service')!;
    expect(svc.isSvc).toBe(true);
    expect(svc.low).toBe(false);
    expect(svc.closeVal).toBe(0);
    const rod = list.find((x) => x.name === 'Steel Rod 12mm')!;
    expect(rod.closeQty).toBe(130);
    expect(rod.low).toBe(true);
  });

  it('rolls over Financial Year cleanly keeping next-FY opening Trial Balance balanced', () => {
    const next = rolloverFinancialYear(sample);
    expect(next.co.fy).toBe('2027-28');
    expect(next.vch.length).toBe(0);
    const tb = trialBalance(next, '2027-04-01', '2028-03-31');
    expect(tb.openDiff).toBe(0);
    expect(tb.diff).toBe(0);
    const nextCap = next.acc.find((a) => a.code === '3001')!;
    // Capital opening = -25,00,000 - 1,55,460 (net profit) = -26,55,460
    expect(nextCap.open).toBe(-2655460);
  });

  it('computes ratios, GSTR-1 JSON, Tally XML, payroll, calculator, and Indian words', () => {
    const ratios = computeRatios(sample, '2026-04-01', '2027-03-31');
    expect(ratios.grossMargin).toBeGreaterThan(70);
    expect(ratios.cashFlow.inflow).toBeGreaterThan(0);

    const gstr1 = buildGstr1Json(sample, '2026-04-01', '2027-03-31');
    expect(gstr1.b2b.length).toBeGreaterThan(0);
    expect(gstr1.hsn.data.length).toBe(4);

    const xml = buildTallyXml(sample);
    expect(xml).toContain('<ENVELOPE>');
    expect(xml).toContain('<LEDGER NAME="HDFC Bank"');
    expect(xml).toContain('<VOUCHERNUMBER>SI-0001</VOUCHERNUMBER>');

    const pay = calcEmployeePay(sample.emp[1], sample.ps);
    expect(pay.pfEmp).toBeLessThanOrEqual(1800);
    expect(pay.pfEr).toBe(pay.pfEmp);

    expect(evalCalculator('(12500 * 1.18) - 450')).toBe(14300);
    expect(numToWordsINR(1234567.89)).toBe('Rupees Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven and Eighty Nine Paise Only');
  });

  it('imports Tally XML export cleanly into a blank company and stays balanced', () => {
    const xml = buildTallyXml(sample);
    const blank = createBlankCompany('Migrated Co', '2026-27', '27AABCA1234F1Z5', '27');
    const res = importTallyXml(blank, xml);
    expect(res.vouchersAdded).toBe(sample.vch.length);
    expect(res.skipped).toBe(0);
    const tb = trialBalance(res.data, '2026-04-01', '2027-03-31');
    expect(tb.diff).toBe(0);
  });

  it('reconciles GSTR-2B CSV/JSON against Purchase Register', () => {
    const csv = [
      'gstin,invNo,date,taxable,tax',
      '27AAACK4411D1Z9,KP/26-27/114,2026-10-05,27000,3240', // Matched
      '07AABFS8822E1Z2,SL/DEL/089,2026-10-18,32000,5000',   // Mismatch
      '27AAXYZ9999A1Z1,SUP/999,2026-11-01,10000,1800',      // Portal Only
    ].join('\n');
    const portal = parseGstr2bInput(csv);
    const rows = reconcileGstr2b(sample, portal, '2026-04-01', '2027-03-31');
    expect(rows.find((r) => r.invNo === 'KP/26-27/114')?.status).toBe('Matched');
    expect(rows.find((r) => r.invNo === 'SL/DEL/089')?.status).toBe('Mismatch');
    expect(rows.find((r) => r.invNo === 'DTC/26/41')?.status).toBe('Books Only');
    expect(rows.find((r) => r.invNo === 'SUP/999')?.status).toBe('Portal Only');
  });

  it('handles UTF-8 BOM, quoted CSV commas, comma-formatted numbers, and XML Dr/Cr suffixes', () => {
    const bomCsv = [
      '\uFEFFgstin,invNo,date,taxable,tax',
      '"27AAACK4411D1Z9","KP/26-27/114","05-10-2026","27,000.00","3,240.00"',
    ].join('\n');
    const portal = parseGstr2bInput(bomCsv);
    expect(portal).toHaveLength(1);
    expect(portal[0].taxable).toBe(27000);
    expect(portal[0].tax).toBe(3240);

    const xmlWithCommas = `
      <ENVELOPE><BODY><IMPORTDATA><REQUESTDATA>
        <TALLYMESSAGE><LEDGER NAME="Test Debtor">
          <NAME>Test Debtor</NAME><PARENT>Sundry Debtors</PARENT>
          <OPENINGBALANCE>12,500.50 Dr</OPENINGBALANCE>
        </LEDGER></TALLYMESSAGE>
        <TALLYMESSAGE><LEDGER NAME="Capital">
          <NAME>Capital</NAME><PARENT>Capital Account</PARENT>
          <OPENINGBALANCE>12,500.50 Cr</OPENINGBALANCE>
        </LEDGER></TALLYMESSAGE>
      </REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
    const blank = createBlankCompany('Comma Test', '2026-27', '27AABCA1234F1Z5', '27');
    const res = importTallyXml(blank, xmlWithCommas);
    expect(res.data.acc.find((a) => a.name === 'Test Debtor')?.open).toBe(12500.5);

    // Unregistered Credit Note should never emit an empty ctin entry in GSTR-1 CDNR
    const unregSample = structuredClone(sample);
    unregSample.vch.push({
      no: 'CN-UNREG', type: 'Credit Note', date: '2026-10-15', pos: '27', taxMode: 'INTRA',
      narr: 'Walk-in return', lines: [['4001', 100, 0], ['1001', 0, 100]],
    });
    const gstr1 = buildGstr1Json(unregSample, '2026-04-01', '2027-03-31');
    expect(gstr1.cdnr.every((c) => c.ctin.length > 0)).toBe(true);
  });

  it('handles BRS asOf dates, cleared-after-cutoff, direction-safe CSV matching, and per-bank clearance', () => {
    const d = structuredClone(sample);
    // Mark cheque RC-0002 (50000 Dr, date 2026-12-18) cleared on 2027-01-05
    const rc2 = d.vch.find((v) => v.no === 'RC-0002')!;
    rc2.bankMeta = { ...(rc2.bankMeta || {}), clearedByAcc: { '1002': '2027-01-05' }, clearedDate: '2027-01-05' };

    // As on 2026-12-31, RC-0002 is still uncleared (clearedAfterAsOf)
    const dec = bankReconciliation(d, '1002', '2026-12-31');
    expect(dec.unclearedDr).toBe(50000);
    expect(dec.txns.find((t) => t.v.no === 'RC-0002')?.clearedAfterAsOf).toBe(true);

    // As on 2027-01-31, RC-0002 is cleared
    const jan = bankReconciliation(d, '1002', '2027-01-31');
    expect(jan.unclearedDr).toBe(0);

    // 4-col bank statement CSV: debit (withdrawal) must NOT match a receipt (book Dr)
    const csv = [
      '\uFEFFDate,Description,Debit,Credit',
      '22/12/2026,Wrong direction withdrawal,"50,000.00",',
      '24/12/2026,Cheque 882104 Sharma Logistics,"20,000.00",',
    ].join('\n');
    const parsed = parseBankCsv(csv);
    expect(parsed).toHaveLength(2);
    const res = matchBankStatementRows(sample, '1002', parsed);
    expect(res.matched).toBe(1);
    expect(res.unmatched).toBe(1);
    expect(res.data.vch.find((v) => v.no === 'PM-0002')?.bankMeta?.clearedByAcc?.['1002']).toBe('2026-12-24');
    expect(res.data.vch.find((v) => v.no === 'RC-0002')?.bankMeta?.clearedDate || '').toBe('');
  });
});
