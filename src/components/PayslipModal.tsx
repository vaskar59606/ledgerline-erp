import { Printer, X } from 'lucide-react';
import { useApp } from '../store';
import { calcEmployeePay } from '../core/engine';
import { inr, numToWordsINR } from '../core/utils';

export function PayslipModal() {
  const { data, payslipEmpId, openPayslip } = useApp();
  const emp = payslipEmpId ? data.emp.find((e) => e.id === payslipEmpId) : undefined;
  if (!emp) return null;

  const pay = calcEmployeePay(emp, data.ps);
  const doPrint = () => {
    document.body.classList.add('printing-doc');
    window.print();
    window.setTimeout(() => document.body.classList.remove('printing-doc'), 400);
  };

  return (
    <div className="ov print-target" onMouseDown={(e) => { if (e.target === e.currentTarget) openPayslip(null); }}>
      <div className="modal" style={{ width: 'min(740px, 100%)' }} role="dialog" aria-modal="true">
        <div className="mh">
          <h2>Payslip — {emp.name} ({data.ps.month})</h2>
          <div className="flex">
            <button className="btn pri sm" onClick={doPrint}><Printer size={14} /> Print / PDF</button>
            <button className="btn sm" onClick={() => openPayslip(null)}><X size={14} /> Close</button>
          </div>
        </div>
        <div style={{ padding: 16, background: 'var(--bg)' }}>
          <div className="inv-paper">
            <div className="inv-head">
              <div>
                <h2 style={{ margin: 0, color: '#0f172a' }}>{data.co.name}</h2>
                <div>{data.co.address}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <h2 style={{ margin: 0, fontSize: 16, color: '#0f172a' }}>SALARY SLIP</h2>
                <div><b>Month:</b> {data.ps.month}</div>
              </div>
            </div>
            <div className="inv-grid">
              <div className="inv-box">
                <div><b>Employee:</b> {emp.name} ({emp.id})</div>
                <div><b>Department:</b> {emp.dept} {emp.designation ? `· ${emp.designation}` : ''}</div>
                <div><b>Days:</b> {pay.present} / {pay.days} (LOP: {pay.lop}, OT: {pay.otHrs} hrs)</div>
              </div>
              <div className="inv-box">
                <div><b>Bank A/c:</b> {emp.bank || '—'}</div>
                <div><b>IFSC:</b> {emp.ifsc || '—'}</div>
                <div><b>PAN / UAN:</b> {emp.pan || '—'} / {emp.uan || '—'}</div>
              </div>
            </div>
            <div className="inv-grid">
              <table className="inv-tbl">
                <thead><tr><th>Earnings</th><th className="num">Amount</th></tr></thead>
                <tbody>
                  <tr><td>Basic Pay</td><td className="num">{inr(pay.basic)}</td></tr>
                  <tr><td>Dearness Allowance (DA)</td><td className="num">{inr(pay.da)}</td></tr>
                  <tr><td>House Rent Allowance (HRA)</td><td className="num">{inr(pay.hra)}</td></tr>
                  <tr><td>Other Allowances</td><td className="num">{inr(pay.other)}</td></tr>
                  <tr><td>Overtime</td><td className="num">{inr(pay.otAmt)}</td></tr>
                  <tr style={{ background: '#f1f5f9' }}><td><b>Gross Earnings</b></td><td className="num"><b>{inr(pay.gross)}</b></td></tr>
                </tbody>
              </table>
              <table className="inv-tbl">
                <thead><tr><th>Deductions</th><th className="num">Amount</th></tr></thead>
                <tbody>
                  <tr><td>Provident Fund (EPF 12%)</td><td className="num">{inr(pay.pfEmp)}</td></tr>
                  <tr><td>ESI (0.75%)</td><td className="num">{inr(pay.esiEmp)}</td></tr>
                  <tr><td>Professional Tax (PT)</td><td className="num">{inr(pay.pt)}</td></tr>
                  <tr><td>&nbsp;</td><td></td></tr>
                  <tr><td>&nbsp;</td><td></td></tr>
                  <tr style={{ background: '#f1f5f9' }}><td><b>Total Deductions</b></td><td className="num"><b>{inr(pay.pfEmp + pay.esiEmp + pay.pt)}</b></td></tr>
                </tbody>
              </table>
            </div>
            <div className="inv-box" style={{ background: '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                <b>Net Salary Payable</b>
                <b>{inr(pay.net)}</b>
              </div>
              <div style={{ marginTop: 4, color: '#475569' }}>{numToWordsINR(pay.net)}</div>
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 8 }}>
              Employer contributions (not deducted): EPF {inr(pay.pfEr)} · ESI {inr(pay.esiEr)}. Computer-generated payslip.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
