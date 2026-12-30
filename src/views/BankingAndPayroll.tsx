import { useMemo, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { logAndUpdate, useApp } from '../store';
import { accName, bankReconciliation, calcEmployeePay, isBankCash, monthDays, verifyLines } from '../core/engine';
import { exportCsv } from '../core/exports';
import { drCr, fmtDate, inr, inr0, normalizeDateToISO, parseCsvNumber, parseCsvRow, r2 } from '../core/utils';

export function BrsView() {
  const { data, navigate, updateCompany, toast } = useApp();
  const banks = data.acc.filter(isBankCash);
  const [bankCode, setBankCode] = useState(banks.find((b) => b.code === '1002')?.code || banks[0]?.code || '1002');
  const [filter, setFilter] = useState<'ALL' | 'UN' | 'CL'>('ALL');
  const brs = useMemo(() => bankReconciliation(data, bankCode), [data, bankCode]);

  const rows = brs.txns.filter((t) => filter === 'ALL' || (filter === 'UN' ? !t.cleared : t.cleared));

  const setCleared = async (no: string, dt: string) => {
    await updateCompany((d) => {
      const v = d.vch.find((x) => x.no === no);
      if (v) v.bankMeta = { ...(v.bankMeta || {}), clearedDate: dt };
      return logAndUpdate(d, 'BRS', no, dt ? `Cleared on ${fmtDate(dt)}` : 'Cleared date removed');
    });
    toast(dt ? `${no} reconciled` : `${no} marked pending`);
  };

  /* Auto-match bank statement CSV rows (format: date,ref/narration,amount) */
  const handleCsvMatch = async (file?: File) => {
    if (!file) return;
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).slice(1).filter((l) => l.trim());
    let matched = 0;
    await updateCompany((d) => {
      for (const line of lines) {
        const cols = parseCsvRow(line);
        const dt = normalizeDateToISO(cols[0] || '');
        const amt = Math.abs(parseCsvNumber(cols[2]));
        if (!dt || !amt) continue;
        const candidate = d.vch.find((v) => {
          if (v.bankMeta?.clearedDate) return false;
          const bl = v.lines.find((l) => l[0] === bankCode);
          return bl && Math.abs((bl[1] || bl[2]) - amt) < 0.01;
        });
        if (candidate) {
          candidate.bankMeta = { ...(candidate.bankMeta || {}), clearedDate: dt };
          matched++;
        }
      }
      return logAndUpdate(d, 'BRS', 'CSV', `Auto-matched ${matched} entries from ${file.name}`);
    });
    toast(`Auto-matched ${matched} bank statement row(s)`);
  };

  return (
    <div>
      <div className="flex mb">
        <div><h1>Bank Reconciliation (BRS)</h1><p className="sub" style={{ margin: 0 }}>Match Book Balance vs Bank Statement Balance manually or via CSV auto-match.</p></div>
        <div className="sp" />
        <label className="btn sm" style={{ cursor: 'pointer' }}>
          <FileUp size={13} /> Import Bank CSV
          <input type="file" accept=".csv,text/csv" hidden onChange={(e) => { void handleCsvMatch(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <select className="in" style={{ maxWidth: 200 }} value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
          {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
        <select className="in" style={{ maxWidth: 145 }} value={filter} onChange={(e) => setFilter(e.target.value as 'ALL' | 'UN' | 'CL')}>
          <option value="ALL">All entries</option><option value="UN">Unreconciled</option><option value="CL">Reconciled</option>
        </select>
      </div>
      <div className="cards">
        <div className="card"><div className="k">Balance as per Books</div><div className="v">{drCr(brs.bookBal)}</div></div>
        <div className="card"><div className="k">Less: Uncleared Deposits</div><div className="v bad-txt">{inr(brs.unclearedDr)}</div></div>
        <div className="card"><div className="k">Add: Uncleared Payments</div><div className="v ok-txt">{inr(brs.unclearedCr)}</div></div>
        <div className="card"><div className="k">Balance as per Bank</div><div className="v">{drCr(brs.bankBal)}</div></div>
      </div>
      <div className="card flush">
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th>Mode / Inst</th><th className="num">Debit</th><th className="num">Credit</th><th>Bank Date</th><th>Status</th></tr></thead>
            <tbody>
              {rows.length ? rows.map((t) => (
                <tr key={t.v.no}>
                  <td>{fmtDate(t.v.date)}</td>
                  <td><button className="lk mono" onClick={() => navigate('vch', { editNo: t.v.no })}>{t.v.no}</button></td>
                  <td>{t.v.party ? accName(data, t.v.party) : (t.v.narr || t.v.type)}</td>
                  <td>{t.v.bankMeta?.mode || ''} {t.v.bankMeta?.instNo && <span className="mono muted">{t.v.bankMeta.instNo}</span>}</td>
                  <td className="num">{t.dr ? inr(t.dr) : ''}</td>
                  <td className="num">{t.cr ? inr(t.cr) : ''}</td>
                  <td><input type="date" className="in" style={{ width: 146 }} value={t.v.bankMeta?.clearedDate || ''} onChange={(e) => void setCleared(t.v.no, e.target.value)} /></td>
                  <td><span className={`badge ${t.cleared ? 'Reconciled' : 'Unreconciled'}`}>{t.cleared ? 'Reconciled' : 'Pending'}</span></td>
                </tr>
              )) : <tr><td colSpan={8} className="muted">No matching bank entries.</td></tr>}
            </tbody>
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
