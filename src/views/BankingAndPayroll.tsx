import { useMemo, useState } from 'react';
import { Download, FileUp, Printer, X } from 'lucide-react';
import { logAndUpdate, useApp } from '../store';
import { accName, bankReconciliation, calcEmployeePay, isBankCash, monthDays, verifyLines } from '../core/engine';
import { exportCsv } from '../core/exports';
import { matchBankStatementRows, parseBankCsv } from '../core/importers';
import { drCr, fmtDate, inr, inr0, r2 } from '../core/utils';

export function BrsView() {
  const { data, period, navigate, updateCompany, toast } = useApp();
  const allBankCash = data.acc.filter(isBankCash);
  const bankOnly = allBankCash.filter((b) => b.code !== '1001' && !/^cash\b/i.test(b.name.trim()));
  const banks = bankOnly.length ? bankOnly : allBankCash;

  const [bankCode, setBankCode] = useState(banks.find((b) => b.code === '1002')?.code || banks[0]?.code || '1002');
  const [filter, setFilter] = useState<'ALL' | 'UN' | 'CL'>('ALL');
  const [asOf, setAsOf] = useState(period.to || '');
  const [stmtBalRaw, setStmtBalRaw] = useState('');

  const brs = useMemo(() => bankReconciliation(data, bankCode, asOf), [data, bankCode, asOf]);
  const rows = brs.txns.filter((t) => filter === 'ALL' || (filter === 'UN' ? !t.cleared : t.cleared));

  const hasStmtBal = stmtBalRaw.trim() !== '' && Number.isFinite(Number(stmtBalRaw));
  const stmtBal = hasStmtBal ? r2(Number(stmtBalRaw)) : 0;
  const stmtDiff = hasStmtBal ? r2(stmtBal - brs.bankBal) : 0;

  const setCleared = async (no: string, dt: string) => {
    const target = data.vch.find((x) => x.no === no);
    if (dt && target && dt < target.date) {
      toast(`Bank date cannot be earlier than voucher date (${fmtDate(target.date)})`);
      return;
    }
    await updateCompany((d) => {
      const v = d.vch.find((x) => x.no === no);
      if (v) {
        const prevMap = v.bankMeta?.clearedByAcc || {};
        const nextMap = { ...prevMap };
        if (dt) nextMap[bankCode] = dt;
        else delete nextMap[bankCode];
        v.bankMeta = {
          ...(v.bankMeta || {}),
          clearedByAcc: nextMap,
          // Keep legacy clearedDate synced when there is no conflicting bank account entry
          clearedDate: Object.keys(nextMap).length <= 1 ? dt : (v.bankMeta?.clearedDate || dt),
        };
      }
      return logAndUpdate(d, 'BRS', no, dt ? `Cleared (${bankCode}) on ${fmtDate(dt)}` : `Cleared date removed (${bankCode})`);
    });
    toast(dt ? `${no} reconciled` : `${no} marked pending`);
  };

  /* Auto-match bank statement CSV (supports 3-col signed or 4+ col debit/credit exports) */
  const handleCsvMatch = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = parseBankCsv(await file.text());
      if (!parsed.length) {
        toast('No valid rows found (expected Date, Narration/Ref, Amount or Debit/Credit)');
        return;
      }
      const res = matchBankStatementRows(data, bankCode, parsed);
      await updateCompany(() => logAndUpdate(res.data, 'BRS', 'CSV', `Auto-matched ${res.matched} row(s), ${res.unmatched} unmatched from ${file.name}`));
      toast(`Matched ${res.matched} row(s)${res.unmatched ? ` · ${res.unmatched} unmatched` : ''}`);
    } catch {
      toast('Could not parse bank statement CSV');
    }
  };

  const bankName = banks.find((b) => b.code === bankCode)?.name || 'Bank';

  return (
    <div>
      <div className="flex mb" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1>Bank Reconciliation (BRS)</h1>
          <p className="sub" style={{ margin: 0 }}>
            {bankName} · {asOf ? `As on ${fmtDate(asOf)}` : 'All Dates'} · {brs.reconciledCnt} reconciled, {brs.pendingCnt} pending
          </p>
        </div>
        <div className="sp" />
        <label className="btn sm" style={{ cursor: 'pointer' }} title="Supports Date,Ref,Amount or Date,Description,Debit,Credit">
          <FileUp size={13} /> Import Bank CSV
          <input type="file" accept=".csv,text/csv" hidden onChange={(e) => { void handleCsvMatch(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <button
          className="btn sm"
          onClick={() => {
            exportCsv(
              `brs-${bankCode}-${asOf || 'all'}.csv`,
              ['Voucher Date', 'Voucher No', 'Type', 'Particulars', 'Mode', 'Inst No', 'Debit', 'Credit', 'Bank Date', 'Status'],
              rows.map((t) => [
                t.v.date,
                t.v.no,
                t.v.type,
                t.v.party ? accName(data, t.v.party) : (t.v.narr || t.v.type),
                t.v.bankMeta?.mode || '',
                t.v.bankMeta?.instNo || '',
                t.dr ? t.dr.toFixed(2) : '',
                t.cr ? t.cr.toFixed(2) : '',
                t.clearedDate || '',
                t.cleared ? 'Reconciled' : t.clearedAfterAsOf ? 'Cleared Later' : 'Pending',
              ])
            );
            toast('BRS CSV exported');
          }}
        >
          <Download size={13} /> CSV
        </button>
        <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
      </div>

      <div className="cards">
        <div className="card"><div className="k">Balance as per Books</div><div className="v">{drCr(brs.bookBal)}</div></div>
        <div className="card"><div className="k">Less: Uncleared Deposits</div><div className="v bad-txt">{inr(brs.unclearedDr)}</div><small className="muted">Dr in books, not in bank</small></div>
        <div className="card"><div className="k">Add: Uncleared Payments</div><div className="v ok-txt">{inr(brs.unclearedCr)}</div><small className="muted">Cr in books, not in bank</small></div>
        <div className="card"><div className="k">Balance as per Bank</div><div className="v">{drCr(brs.bankBal)}</div><small className="muted">Computed bank balance</small></div>
      </div>

      {hasStmtBal && (
        <div className={`note ${Math.abs(stmtDiff) < 0.01 ? 'ok' : 'warn'}`}>
          <span>
            Statement Balance: <b>{drCr(stmtBal)}</b> · Computed Bank Balance: <b>{drCr(brs.bankBal)}</b> ·{' '}
            {Math.abs(stmtDiff) < 0.01 ? (
              <b>Fully Reconciled (₹0.00 diff)</b>
            ) : (
              <b>Unreconciled Diff: {drCr(stmtDiff)}</b>
            )}
          </span>
          <button className="btn sm" onClick={() => setStmtBalRaw('')}>Clear</button>
        </div>
      )}

      <div className="card flush">
        <div className="ph">
          <select className="in" style={{ maxWidth: 190 }} value={bankCode} aria-label="Bank account" onChange={(e) => setBankCode(e.target.value)}>
            {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
          <label className="flex" style={{ gap: 5, fontSize: 12 }}>
            <span className="muted">As on</span>
            <input type="date" className="in" style={{ width: 142 }} value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </label>
          <select className="in" style={{ maxWidth: 140 }} value={filter} aria-label="Status filter" onChange={(e) => setFilter(e.target.value as 'ALL' | 'UN' | 'CL')}>
            <option value="ALL">All entries</option>
            <option value="UN">Pending ({brs.pendingCnt})</option>
            <option value="CL">Reconciled ({brs.reconciledCnt})</option>
          </select>
          <span className="sp" />
          <label className="flex" style={{ gap: 5, fontSize: 12 }}>
            <span className="muted">Statement Bal</span>
            <input
              type="number"
              step="0.01"
              className="in num"
              style={{ width: 136 }}
              placeholder="Optional"
              value={stmtBalRaw}
              onChange={(e) => setStmtBalRaw(e.target.value)}
            />
          </label>
        </div>

        <div className="wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Voucher</th>
                <th>Particulars</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
                <th>Bank Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((t, idx) => (
                <tr key={`${t.v.no}-${idx}`}>
                  <td>{fmtDate(t.v.date)}</td>
                  <td><button className="lk mono" onClick={() => navigate('vch', { editNo: t.v.no })}>{t.v.no}</button></td>
                  <td className="wrap-txt">
                    <div>{t.v.party ? accName(data, t.v.party) : (t.v.narr || t.v.type)}</div>
                    {(t.v.bankMeta?.mode || t.v.bankMeta?.instNo) && (
                      <div className="muted" style={{ fontSize: 11 }}>
                        {t.v.bankMeta?.mode || ''}{t.v.bankMeta?.instNo ? ` · ` : ''}<span className="mono">{t.v.bankMeta?.instNo || ''}</span>
                      </div>
                    )}
                  </td>
                  <td className="num">{t.dr ? inr(t.dr) : ''}</td>
                  <td className="num">{t.cr ? inr(t.cr) : ''}</td>
                  <td>
                    <div className="flex" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      <input
                        type="date"
                        className="in"
                        style={{ width: 134 }}
                        min={t.v.date}
                        value={t.clearedDate}
                        onChange={(e) => void setCleared(t.v.no, e.target.value)}
                      />
                      {t.clearedDate && (
                        <button
                          type="button"
                          className="btn sm no-print"
                          style={{ padding: '4px 6px' }}
                          title="Clear bank date (mark pending)"
                          onClick={() => void setCleared(t.v.no, '')}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${t.cleared ? 'Reconciled' : t.clearedAfterAsOf ? 'info' : 'Unreconciled'}`}>
                      {t.cleared ? 'Reconciled' : t.clearedAfterAsOf ? 'Cleared Later' : 'Pending'}
                    </span>
                    {t.clearedAfterAsOf && (
                      <div className="muted" style={{ fontSize: 10.5 }}>on {fmtDate(t.clearedDate)}</div>
                    )}
                  </td>
                </tr>
              )) : <tr><td colSpan={7} className="muted">No matching bank entries for this period.</td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Uncleared totals (pending as on {asOf ? fmtDate(asOf) : 'latest'})</td>
                <td className="num bad-txt">{inr(brs.unclearedDr)}</td>
                <td className="num ok-txt">{inr(brs.unclearedCr)}</td>
                <td colSpan={2} className="num muted">Bank: {drCr(brs.bankBal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

export function PayrollView() {
  const { data, navigate, updateCompany, openPayslip, toast } = useApp();
  const [showSheet, setShowSheet] = useState(false);

  if (!data.emp.length) {
    return (
      <div>
        <h1>Payroll</h1>
        <p className="sub">Add employees first to run monthly attendance and payroll.</p>
        <button className="btn pri" onClick={() => navigate('settings', { settingsTab: 'emp' })}>Add Employees in Settings</button>
      </div>
    );
  }

  const ps = data.ps;
  const days = monthDays(ps.month);
  const rows = data.emp.map((e) => ({ emp: e, calc: calcEmployeePay(e, ps) }));
  const sum = (fn: (x: typeof rows[number]['calc']) => number) => r2(rows.reduce((s, x) => s + fn(x.calc), 0));
  const vchNo = `PY-${ps.month.replace('-', '')}`;
  const alreadyPosted = data.vch.some((v) => v.no === vchNo);

  const postPayroll = async () => {
    if (alreadyPosted) { toast(`${vchNo} is already posted`); return; }
    const gross = sum((c) => c.gross);
    const pfE = sum((c) => c.pfEmp);
    const pfR = sum((c) => c.pfEr);
    const esE = sum((c) => c.esiEmp);
    const esR = sum((c) => c.esiEr);
    const pt = sum((c) => c.pt);
    const net = sum((c) => c.net);
    const lines: [string, number, number][] = [
      ['5002', gross + esR, 0], ['5007', pfR, 0],
      ['2310', 0, pfE + pfR], ['2320', 0, esE + esR], ['2330', 0, pt], ['2300', 0, net],
    ];
    const filtered = lines.filter((l) => l[1] > 0 || l[2] > 0);
    const err = verifyLines(data, filtered);
    if (err) { toast(err); return; }
    await updateCompany((d) => {
      d.vch.push({
        no: vchNo, type: 'Payroll', date: `${ps.month}-${String(days).padStart(2, '0')}`,
        ref: vchNo, narr: `Salary for ${ps.month}`, lines: filtered,
      });
      return logAndUpdate(d, 'CREATE', vchNo, `Payroll posted · Net ${inr(net)}`);
    });
    toast(`${vchNo} posted · Net ${inr(net)}`);
  };

  return (
    <div>
      <h1>Payroll &amp; Payslips</h1>
      <p className="sub">Attendance, Indian PF (Emp+Er 12%, ₹15k cap), ESI, PT, double-entry posting, Bank CSV &amp; printable payslips.</p>
      {alreadyPosted && (
        <div className="note warn">
          <span>Payroll voucher <b className="mono">{vchNo}</b> is already posted — attendance is locked. Open the voucher to alter or delete it first.</span>
          <button className="btn sm" onClick={() => navigate('vch', { editNo: vchNo })}>Open Voucher {vchNo} →</button>
        </div>
      )}
      <div className="card flush mb">
        <div className="ph">
          <h2>Attendance &amp; Overtime</h2>
          <input type="month" className="in" style={{ maxWidth: 165 }} value={ps.month} onChange={(e) => e.target.value && void updateCompany((d) => { d.ps.month = e.target.value; return d; })} />
          <label className="flex">Std hrs <input type="number" className="in num" style={{ width: 72 }} disabled={alreadyPosted} value={ps.stdHrs} onChange={(e) => void updateCompany((d) => { d.ps.stdHrs = Number(e.target.value) || 208; return d; })} /></label>
          <label className="flex">OT × <input type="number" step="0.5" className="in num" style={{ width: 64 }} disabled={alreadyPosted} value={ps.otMult} onChange={(e) => void updateCompany((d) => { d.ps.otMult = Number(e.target.value) || 2; return d; })} /></label>
          <span className="sp" />
          <button className="btn pri" onClick={() => setShowSheet(true)}>Payroll Autofill</button>
        </div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>ID</th><th>Employee</th><th>Dept</th><th className="num">Base Gross</th><th className="num">Days</th><th className="num">Present</th><th className="num">LOP</th><th className="num">OT Hrs</th><th /></tr></thead>
            <tbody>
              {rows.map(({ emp, calc }) => (
                <tr key={emp.id}>
                  <td className="mono">{emp.id}</td><td>{emp.name}</td><td>{emp.dept}</td>
                  <td className="num">{inr(emp.basic + emp.da + emp.hra + emp.other)}</td>
                  <td className="num">{calc.days}</td><td className="num">{calc.present}</td>
                  <td className="num"><input type="number" min="0" max={days} className="in num" style={{ width: 74, display: 'inline-block' }} disabled={alreadyPosted} value={calc.lop} onChange={(e) => void updateCompany((d) => { d.ps.lop[emp.id] = Math.min(Math.max(Number(e.target.value) || 0, 0), days); return d; })} /></td>
                  <td className="num"><input type="number" min="0" step="0.5" className="in num" style={{ width: 74, display: 'inline-block' }} disabled={alreadyPosted} value={calc.otHrs} onChange={(e) => void updateCompany((d) => { d.ps.ot[emp.id] = Math.max(Number(e.target.value) || 0, 0); return d; })} /></td>
                  <td className="num"><button className="btn sm" onClick={() => openPayslip(emp.id)}>Payslip</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showSheet && (
        <div className="card flush">
          <div className="ph">
            <h2>Payroll Sheet · {ps.month}</h2>
            <span className="sp" />
            <button className="btn sm" onClick={() => {
              exportCsv(`bank-salary-${ps.month}.csv`, ['Beneficiary', 'Account No', 'IFSC', 'Net Amount', 'Narration'],
                rows.map(({ emp, calc }) => [emp.name, emp.bank, emp.ifsc, calc.net.toFixed(2), `Salary ${ps.month}`]));
              toast('Bank CSV downloaded');
            }}><Download size={13} /> Bank CSV</button>
            {alreadyPosted ? (
              <button className="btn sm" onClick={() => navigate('vch', { editNo: vchNo })}>Open Voucher {vchNo}</button>
            ) : (
              <button className="btn pri sm" onClick={() => void postPayroll()}>Post Payroll Voucher</button>
            )}
          </div>
          <div className="wrap">
            <table className="tbl">
              <thead><tr><th>Employee</th><th className="num">Present</th><th className="num">OT</th><th className="num">Gross</th><th className="num">Emp PF</th><th className="num">Emp ESI</th><th className="num">PT</th><th className="num">Net Pay</th><th className="num">Er PF</th><th className="num">Er ESI</th></tr></thead>
              <tbody>
                {rows.map(({ emp, calc }) => (
                  <tr key={emp.id}>
                    <td>{emp.name}</td><td className="num">{calc.present}</td><td className="num">{inr0(calc.otAmt)}</td>
                    <td className="num">{inr0(calc.gross)}</td><td className="num">{inr0(calc.pfEmp)}</td>
                    <td className="num">{inr0(calc.esiEmp)}</td><td className="num">{inr0(calc.pt)}</td>
                    <td className="num"><b>{inr0(calc.net)}</b></td>
                    <td className="num muted">{inr0(calc.pfEr)}</td><td className="num muted">{inr0(calc.esiEr)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td><td />
                  <td className="num">{inr0(sum((c) => c.otAmt))}</td><td className="num">{inr0(sum((c) => c.gross))}</td>
                  <td className="num">{inr0(sum((c) => c.pfEmp))}</td><td className="num">{inr0(sum((c) => c.esiEmp))}</td>
                  <td className="num">{inr0(sum((c) => c.pt))}</td><td className="num">{inr0(sum((c) => c.net))}</td>
                  <td className="num">{inr0(sum((c) => c.pfEr))}</td><td className="num">{inr0(sum((c) => c.esiEr))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
