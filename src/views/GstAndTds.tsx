import { useMemo, useState } from 'react';
import { Download, FileJson, FileUp, Printer } from 'lucide-react';
import { useApp } from '../store';
import { accName, gstSummary, outstandingAgeing, tdsRegister } from '../core/engine';
import { buildGstr1Json, exportCsv } from '../core/exports';
import { parseGstr2bInput, reconcileGstr2b, type Gstr2bMatchRow } from '../core/importers';
import { downloadFile, fmtDate, inr, inr0, r2, todayISO } from '../core/utils';

export function GstSummaryView() {
  const { data, period, toast } = useApp();
  const [tab, setTab] = useState<'3b' | '2b'>('3b');
  const [reconRows, setReconRows] = useState<Gstr2bMatchRow[]>([]);
  const g = useMemo(() => gstSummary(data, period.from, period.to), [data, period]);
  const outTot = r2(g.out.cgst + g.out.sgst + g.out.igst);
  const itcTot = r2(g.itc.cgst + g.itc.sgst + g.itc.igst);

  const downloadJson = () => {
    const payload = buildGstr1Json(data, period.from, period.to);
    downloadFile(`gstr1-${data.co.gstin || 'company'}-${payload.fp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    toast('GSTR-1 JSON exported (portal format)');
  };

  const handle2bUpload = async (file?: File) => {
    if (!file) return;
    try {
      const portal = parseGstr2bInput(await file.text());
      const rows = reconcileGstr2b(data, portal, period.from, period.to);
      setReconRows(rows);
      setTab('2b');
      toast(`Reconciled ${portal.length} GSTR-2B portal invoice(s)`);
    } catch {
      toast('Could not parse GSTR-2B file (use JSON or CSV)');
    }
  };

  return (
    <div>
      <div className="flex mb">
        <div><h1>GST Summary (GSTR-1 / 2B / 3B)</h1><p className="sub" style={{ margin: 0 }}>Split CGST/SGST/IGST liability, ITC, HSN summary, GSTR-2B matching &amp; portal JSON export.</p></div>
        <div className="sp" />
        <label className="btn sm" style={{ cursor: 'pointer' }}>
          <FileUp size={13} /> Import GSTR-2B
          <input type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={(e) => { void handle2bUpload(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <button className="btn teal sm" onClick={downloadJson}><FileJson size={14} /> GSTR-1 JSON</button>
        <button className="btn sm" onClick={() => {
          exportCsv('gstr1-hsn-summary.csv', ['HSN', 'UOM', 'GST%', 'Qty', 'Taxable', 'CGST', 'SGST', 'IGST', 'TotalTax'],
            g.hsn.map((h) => [h.hsn, h.uom, h.gst, h.qty, h.taxable, h.cgst, h.sgst, h.igst, r2(h.cgst + h.sgst + h.igst)]));
          toast('HSN CSV exported');
        }}><Download size={13} /> HSN CSV</button>
        <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
      </div>

      <div className="tabs">
        <button className={`btn sm ${tab === '3b' ? 'pri' : ''}`} onClick={() => setTab('3b')}>GSTR-3B &amp; HSN</button>
        <button className={`btn sm ${tab === '2b' ? 'pri' : ''}`} onClick={() => setTab('2b')}>GSTR-2B Reconciliation {reconRows.length ? `(${reconRows.length})` : ''}</button>
      </div>

      {tab === '2b' ? (
        <div className="card flush">
          <div className="ph">
            <h2>GSTR-2B vs Books (Purchase Bills)</h2>
            <span className="sp" />
            <small className="muted">Upload portal JSON or CSV (gstin,invNo,date,taxable,tax)</small>
          </div>
          <div className="wrap">
            <table className="tbl">
              <thead><tr><th>Status</th><th>GSTIN</th><th>Invoice No.</th><th>Date</th><th className="num">Books Tax</th><th className="num">Portal 2B Tax</th><th className="num">Diff</th></tr></thead>
              <tbody>
                {reconRows.length ? reconRows.map((r, i) => (
                  <tr key={`${r.invNo}-${i}`}>
                    <td><span className={`badge ${r.status === 'Matched' ? 'ok' : r.status === 'Mismatch' ? 'warn' : 'bad'}`}>{r.status}</span></td>
                    <td className="mono">{r.gstin || '—'}</td>
                    <td className="mono"><b>{r.invNo}</b></td>
                    <td>{fmtDate(r.date)}</td>
                    <td className="num">{inr(r.booksTax)}</td>
                    <td className="num">{inr(r.portalTax)}</td>
                    <td className={`num ${Math.abs(r.diff) > 1 ? 'bad-txt' : 'ok-txt'}`}>{inr(r.diff)}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="muted">Upload a GSTR-2B JSON or CSV file above to reconcile supplier ITC invoices against your Purchase Register.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <>
      <div className="cards">
        <div className="card"><div className="k">Outward Taxable</div><div className="v">{inr(g.out.taxable)}</div><small className="muted">B2B {inr0(g.out.b2b)} · B2C {inr0(g.out.b2c)}</small></div>
        <div className="card"><div className="k">Output GST (3.1)</div><div className="v">{inr(outTot)}</div><small className="muted">{g.out.cnt} sales / CN docs</small></div>
        <div className="card"><div className="k">Eligible ITC (4)</div><div className="v ok-txt">{inr(itcTot)}</div><small className="muted">{g.itc.cnt} purchase / DN docs</small></div>
        <div className="card"><div className="k">Net GST {g.net.total >= 0 ? 'Payable' : 'Credit'}</div><div className={`v ${g.net.total > 0 ? 'warn-txt' : 'ok-txt'}`}>{inr(Math.abs(g.net.total))}</div><small className="muted">Before cross-utilization</small></div>
      </div>

      <div className="card flush mb">
        <div className="ph"><h2>GSTR-3B Liability vs ITC Offset</h2></div>
        <table className="tbl">
          <thead><tr><th>Tax Head</th><th className="num">Output Tax (3.1)</th><th className="num">ITC Available (4)</th><th className="num">Net Payable / (Credit)</th></tr></thead>
          <tbody>
            <tr><td><b>CGST</b></td><td className="num">{inr(g.out.cgst)}</td><td className="num">{inr(g.itc.cgst)}</td><td className={`num ${g.net.cgst > 0 ? 'warn-txt' : 'ok-txt'}`}><b>{inr(g.net.cgst)}</b></td></tr>
            <tr><td><b>SGST</b></td><td className="num">{inr(g.out.sgst)}</td><td className="num">{inr(g.itc.sgst)}</td><td className={`num ${g.net.sgst > 0 ? 'warn-txt' : 'ok-txt'}`}><b>{inr(g.net.sgst)}</b></td></tr>
            <tr><td><b>IGST</b></td><td className="num">{inr(g.out.igst)}</td><td className="num">{inr(g.itc.igst)}</td><td className={`num ${g.net.igst > 0 ? 'warn-txt' : 'ok-txt'}`}><b>{inr(g.net.igst)}</b></td></tr>
          </tbody>
          <tfoot><tr><td>Total</td><td className="num">{inr(outTot)}</td><td className="num">{inr(itcTot)}</td><td className="num">{inr(g.net.total)}</td></tr></tfoot>
        </table>
      </div>

      <div className="card flush">
        <div className="ph"><h2>HSN / SAC Summary (Outward Supplies)</h2></div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>HSN/SAC</th><th>UOM</th><th className="num">GST%</th><th className="num">Qty</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Total Tax</th></tr></thead>
            <tbody>
              {g.hsn.length ? g.hsn.map((h) => (
                <tr key={`${h.hsn}-${h.gst}`}>
                  <td className="mono">{h.hsn}</td><td>{h.uom}</td><td className="num">{h.gst}%</td><td className="num">{h.qty}</td>
                  <td className="num">{inr(h.taxable)}</td><td className="num">{inr(h.cgst)}</td><td className="num">{inr(h.sgst)}</td><td className="num">{inr(h.igst)}</td>
                  <td className="num"><b>{inr(h.cgst + h.sgst + h.igst)}</b></td>
                </tr>
              )) : <tr><td colSpan={9} className="muted">No outward supplies in this period.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
}

export function TdsView() {
  const { data, period, navigate, toast } = useApp();
  const t = useMemo(() => tdsRegister(data, period.from, period.to), [data, period]);

  return (
    <div>
      <div className="flex mb">
        <div><h1>TDS Register &amp; Payable</h1><p className="sub" style={{ margin: 0 }}>Track deductions (194C/194J/194I/194H/194Q) and record challan deposits.</p></div>
        <div className="sp" />
        <button className="btn sm" onClick={() => {
          exportCsv('tds-register.csv', ['Date', 'Voucher', 'Party', 'Section', 'Kind', 'Base', 'Rate', 'TDS Amt'],
            t.rows.map((r) => [r.v.date, r.v.no, accName(data, r.v.party), r.sec, r.kind, r.base, r.rate, r.amt]));
          toast('TDS CSV exported');
        }}><Download size={13} /> CSV</button>
        <button className="btn pri" onClick={() => navigate('vch', { vchType: 'Payment', prefillParty: '2340', prefillAmt: Math.max(t.payable, 0) })}>
          Pay TDS Challan
        </button>
      </div>
      <div className="cards">
        <div className="card"><div className="k">TDS Deducted</div><div className="v">{inr(t.deducted)}</div></div>
        <div className="card"><div className="k">TDS Deposited</div><div className="v ok-txt">{inr(t.deposited)}</div></div>
        <div className="card"><div className="k">Net TDS Payable</div><div className={`v ${t.payable > 0 ? 'warn-txt' : 'ok-txt'}`}>{inr(Math.max(t.payable, 0))}</div></div>
      </div>
      <div className="card flush mb">
        <div className="ph"><h2>Section-wise Summary</h2></div>
        <table className="tbl">
          <thead><tr><th>Section</th><th className="num">Entries</th><th className="num">Base Amount</th><th className="num">TDS Deducted</th></tr></thead>
          <tbody>
            {t.bySec.length ? t.bySec.map((s) => (
              <tr key={s.sec}><td><b>{s.sec}</b></td><td className="num">{s.cnt}</td><td className="num">{inr(s.base)}</td><td className="num">{inr(s.amt)}</td></tr>
            )) : <tr><td colSpan={4} className="muted">No TDS deductions in this period.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card flush">
        <div className="ph"><h2>TDS Transaction Ledger</h2></div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Voucher</th><th>Party</th><th>Section</th><th>Kind</th><th className="num">Base</th><th className="num">Rate%</th><th className="num">TDS Amt</th></tr></thead>
            <tbody>
              {t.rows.length ? t.rows.map((r, i) => (
                <tr key={`${r.v.no}-${i}`}>
                  <td>{fmtDate(r.v.date)}</td>
                  <td><button className="lk mono" onClick={() => navigate('vch', { editNo: r.v.no })}>{r.v.no}</button></td>
                  <td>{r.v.party ? accName(data, r.v.party) : r.v.narr}</td>
                  <td>{r.sec}</td>
                  <td><span className={`badge ${r.kind === 'Deposited' ? 'ok' : 'warn'}`}>{r.kind}</span></td>
                  <td className="num">{r.base ? inr(r.base) : '—'}</td>
                  <td className="num">{r.rate ? `${r.rate}%` : '—'}</td>
                  <td className="num"><b>{inr(r.amt)}</b></td>
                </tr>
              )) : <tr><td colSpan={8} className="muted">No TDS transactions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function OutstandingView({ kind }: { kind: 'rec' | 'pay' }) {
  const { data, navigate } = useApp();
  const isRec = kind === 'rec';
  const d = useMemo(() => outstandingAgeing(data, kind), [data, kind]);
  const b = d.buckets;

  return (
    <div>
      <div className="flex mb">
        <div><h1>{isRec ? 'Receivables' : 'Payables'} Outstanding &amp; Ageing</h1><p className="sub" style={{ margin: 0 }}>Bill-wise ageing as on {fmtDate(todayISO())} with one-click settlement.</p></div>
        <div className="sp" />
        <div className="tabs" style={{ margin: 0 }}>
          <button className={`btn sm ${isRec ? 'pri' : ''}`} onClick={() => navigate('out-rec')}>Receivables</button>
          <button className={`btn sm ${!isRec ? 'pri' : ''}`} onClick={() => navigate('out-pay')}>Payables</button>
        </div>
      </div>
      <div className="cards">
        <div className="card"><div className="k">Total Pending</div><div className="v">{inr(d.total)}</div><small className="muted">{d.bills.length} open bills</small></div>
        <div className="card"><div className="k">Current / Not Due</div><div className="v ok-txt">{inr(b.cur)}</div></div>
        <div className="card"><div className="k">1–30 Days</div><div className="v warn-txt">{inr(b.d30)}</div></div>
        <div className="card"><div className="k">31–60 Days</div><div className="v warn-txt">{inr(b.d60)}</div></div>
        <div className="card"><div className="k">61+ Days</div><div className="v bad-txt">{inr(r2(b.d90 + b.d90p))}</div></div>
      </div>
      <div className="card flush mb">
        <div className="ph"><h2>Party-wise Ageing</h2></div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Party</th><th className="num">Bills</th><th className="num">Current</th><th className="num">1–30 d</th><th className="num">31–60 d</th><th className="num">61–90 d</th><th className="num">90+ d</th><th className="num">Total</th></tr></thead>
            <tbody>
              {d.parties.length ? d.parties.map((p) => (
                <tr key={p.code}>
                  <td><button className="lk" onClick={() => navigate('ledger', { ledgerCode: p.code })}>{p.name}</button></td>
                  <td className="num">{p.bills}</td>
                  <td className="num">{p.cur ? inr(p.cur) : '—'}</td>
                  <td className="num">{p.d30 ? inr(p.d30) : '—'}</td>
                  <td className="num">{p.d60 ? inr(p.d60) : '—'}</td>
                  <td className="num">{p.d90 ? inr(p.d90) : '—'}</td>
                  <td className="num bad-txt">{p.d90p ? inr(p.d90p) : '—'}</td>
                  <td className="num"><b>{inr(p.total)}</b></td>
                </tr>
              )) : <tr><td colSpan={8} className="muted">All bills settled!</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card flush">
        <div className="ph"><h2>Bill-wise Pending Details</h2></div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Bill No.</th><th>Date</th><th>Due</th><th>Party</th><th className="num">Bill Amt</th><th className="num">Settled</th><th className="num">Pending</th><th>Ageing</th><th></th></tr></thead>
            <tbody>
              {d.bills.length ? d.bills.map((x) => (
                <tr key={x.v.no}>
                  <td><button className="lk mono" onClick={() => navigate('vch', { editNo: x.v.no })}>{x.v.no}</button></td>
                  <td>{fmtDate(x.v.date)}</td><td>{fmtDate(x.due)}</td>
                  <td><button className="lk" onClick={() => navigate('ledger', { ledgerCode: x.v.party })}>{accName(data, x.v.party)}</button></td>
                  <td className="num">{inr(x.total)}</td><td className="num">{inr(x.settled)}</td><td className="num"><b>{inr(x.pending)}</b></td>
                  <td><span className={`badge ${x.overdueDays > 0 ? 'bad' : 'ok'}`}>{x.overdueDays > 0 ? `${x.overdueDays} d overdue` : `Due in ${-x.overdueDays} d`}</span></td>
                  <td className="num">
                    <button className="btn pri sm" onClick={() => navigate('vch', { vchType: isRec ? 'Receipt' : 'Payment', prefillParty: x.v.party, prefillBill: x.v.no, prefillAmt: x.pending })}>
                      {isRec ? 'Receive' : 'Pay'}
                    </button>
                  </td>
                </tr>
              )) : <tr><td colSpan={9} className="muted">No pending bills.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
