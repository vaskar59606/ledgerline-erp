import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { logAndUpdate, useApp } from '../store';
import type { VoucherType } from '../core/types';
import { accName, billPartyAmount, billSettled, billStatus, voucherTotal } from '../core/engine';
import { exportCsv } from '../core/exports';
import { fmtDate, inRange, inr, inr0, r2 } from '../core/utils';

interface Props {
  title: string;
  sub: string;
  types: VoucherType[];
  newType?: VoucherType;
  newLabel?: string;
}

export function VoucherRegister({ title, sub, types, newType, newLabel }: Props) {
  const { data, period, navigate, updateCompany, openInvoice, toast } = useApp();
  const [q, setQ] = useState('');
  const [ty, setTy] = useState('');
  const [stf, setStf] = useState('');
  const [delNo, setDelNo] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.vch
      .filter((v) => {
        if (!types.includes(v.type)) return false;
        if (ty && v.type !== ty) return false;
        if (!inRange(v.date, period.from, period.to)) return false;
        const st = billStatus(data, v);
        if (stf && st !== stf) return false;
        if (!query) return true;
        return `${v.no} ${v.type} ${v.ref || ''} ${accName(data, v.party)} ${v.narr}`.toLowerCase().includes(query);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  }, [data, types, ty, stf, q, period]);

  const totals = useMemo(() => {
    let dr = 0;
    let cr = 0;
    for (const v of filtered) {
      const amt = voucherTotal(v);
      const isDr = ['Sales', 'Receipt', 'Debit Note'].includes(v.type);
      const both = ['Journal', 'Contra', 'Payroll'].includes(v.type);
      if (both) { dr += amt; cr += amt; }
      else if (isDr) dr += amt;
      else cr += amt;
    }
    return { dr: r2(dr), cr: r2(cr) };
  }, [filtered]);

  const onDelete = async (no: string) => {
    if (delNo !== no) { setDelNo(no); return; }
    setDelNo(null);
    await updateCompany((d) => {
      const v = d.vch.find((x) => x.no === no);
      d.vch = d.vch.filter((x) => x.no !== no);
      return logAndUpdate(d, 'DELETE', no, `${v?.type || 'Voucher'} removed`);
    });
    toast(`Voucher ${no} deleted`);
  };

  return (
    <div>
      <div className="flex mb">
        <div><h1>{title}</h1><p className="sub" style={{ margin: 0 }}>{sub}</p></div>
        <div className="sp" />
        {newType && <button className="btn pri" onClick={() => navigate('vch', { vchType: newType })}>{newLabel}</button>}
      </div>

      <div className="card flush">
        <div className="ph">
          <input className="in" style={{ maxWidth: 250 }} placeholder="Search party, no., ref, narration…" value={q} onChange={(e) => setQ(e.target.value)} />
          {types.length > 1 && (
            <select className="in" style={{ maxWidth: 145 }} value={ty} onChange={(e) => setTy(e.target.value)}>
              <option value="">All types</option>
              {types.map((t) => <option key={t}>{t}</option>)}
            </select>
          )}
          <select className="in" style={{ maxWidth: 130 }} value={stf} onChange={(e) => setStf(e.target.value)}>
            <option value="">All status</option>
            {['Paid', 'Partial', 'Pending', 'Overdue', 'Posted'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <span className="sp" />
          <button
            className="btn sm"
            onClick={() => {
              exportCsv(
                `${title.toLowerCase().replace(/\s+/g, '-')}.csv`,
                ['Date', 'Voucher No', 'Type', 'Party', 'Ref', 'Narration', 'Amount', 'Status'],
                filtered.map((v) => [v.date, v.no, v.type, v.party ? accName(data, v.party) : '', v.ref || '', v.narr, voucherTotal(v).toFixed(2), billStatus(data, v)])
              );
              toast('CSV exported');
            }}
          >
            <Download size={13} /> CSV
          </button>
          <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
        </div>

        <div className="wrap">
          <table className="tbl">
            <thead>
              <tr><th>Date</th><th>Voucher no.</th><th>Type</th><th>Particulars / Party</th><th className="num">Debit</th><th className="num">Credit</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.length ? filtered.map((v) => {
                const amt = voucherTotal(v);
                const isDr = ['Sales', 'Receipt', 'Debit Note'].includes(v.type);
                const both = ['Journal', 'Contra', 'Payroll'].includes(v.type);
                const dr = both || isDr ? amt : 0;
                const cr = both || !isDr ? amt : 0;
                const st = billStatus(data, v);
                const pend = ['Sales', 'Purchase'].includes(v.type) ? r2(billPartyAmount(v) - billSettled(data, v.no)) : 0;
                return (
                  <tr key={v.no}>
                    <td>{fmtDate(v.date)}</td>
                    <td><button className="lk mono" onClick={() => navigate('vch', { editNo: v.no })}>{v.no}</button></td>
                    <td>{v.type}</td>
                    <td className="wrap-txt">
                      {v.party ? <button className="lk" onClick={() => navigate('ledger', { ledgerCode: v.party })}>{accName(data, v.party)}</button> : (v.narr || v.type)}
                      {v.party && v.narr && <div className="muted" style={{ fontSize: 11.5 }}>{v.narr}</div>}
                    </td>
                    <td className="num">{dr ? inr(dr) : ''}</td>
                    <td className="num">{cr ? inr(cr) : ''}</td>
                    <td>
                      <span className={`badge ${st}`}>{st}</span>
                      {pend > 0.01 && st !== 'Paid' && <div className="muted" style={{ fontSize: 11 }}>Due {inr0(pend)}</div>}
                    </td>
                    <td className="num">
                      <div className="flex" style={{ justifyContent: 'flex-end', gap: 4 }}>
                        {['Sales', 'Credit Note', 'Debit Note'].includes(v.type) && (
                          <button className="btn sm" onClick={() => openInvoice(v.no)}>Print</button>
                        )}
                        {pend > 0.01 && (
                          <button
                            className="btn sm"
                            onClick={() => navigate('vch', {
                              vchType: v.type === 'Sales' ? 'Receipt' : 'Payment',
                              prefillParty: v.party, prefillBill: v.no, prefillAmt: pend,
                            })}
                          >
                            {v.type === 'Sales' ? 'Receive' : 'Pay'}
                          </button>
                        )}
                        <button className="btn sm" onClick={() => navigate('vch', { editNo: v.no })}>Edit</button>
                        <button className="btn sm bad" onClick={() => void onDelete(v.no)}>{delNo === v.no ? 'Confirm?' : 'Del'}</button>
                      </div>
                    </td>
                  </tr>
                );
              }) : <tr><td colSpan={8} className="muted">No vouchers match your filters for this period.</td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>Total ({filtered.length} vouchers)</td>
                <td className="num">{inr(totals.dr)}</td>
                <td className="num">{inr(totals.cr)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
