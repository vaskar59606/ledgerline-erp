import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { useApp } from '../store';
import { accBy, billStatus } from '../core/engine';
import { STATES } from '../core/constants';
import { fmtDate, inr, numToWordsINR, r2 } from '../core/utils';

export function InvoiceModal() {
  const { data, invoiceNo, openInvoice } = useApp();
  const [qrUrl, setQrUrl] = useState('');
  const [format, setFormat] = useState<'a4' | 'pos'>('a4');

  const v = invoiceNo ? data.vch.find((x) => x.no === invoiceNo) : undefined;
  const items = v?.items || [];
  const subTot = r2(items.reduce((s, i) => s + i.amount, 0));
  const totTax = r2(items.reduce((s, i) => s + i.tax, 0));
  const grand = r2(subTot + totTax);

  useEffect(() => {
    if (!v || !data.co.upiId) { setQrUrl(''); return; }
    const upi = `upi://pay?pa=${encodeURIComponent(data.co.upiId)}&pn=${encodeURIComponent(data.co.name)}&am=${grand.toFixed(2)}&cu=INR&tn=${encodeURIComponent(v.no)}`;
    QRCode.toDataURL(upi, { width: 108, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [v, data.co.upiId, data.co.name, grand]);

  if (!v) return null;
  const co = data.co;
  const party = accBy(data, v.party);
  const pm = party?.meta || {};
  const title = v.type === 'Credit Note' ? 'CREDIT NOTE' : v.type === 'Debit Note' ? 'DEBIT NOTE' : 'TAX INVOICE';
  const isInter = v.taxMode === 'INTER';
  const isNone = v.taxMode === 'NONE';

  const hsnMap: Record<string, { hsn: string; gst: number; taxable: number; tax: number }> = {};
  for (const i of items) {
    const k = `${i.hsn || 'NA'}|${i.gst}`;
    const h = (hsnMap[k] ||= { hsn: i.hsn || 'NA', gst: i.gst, taxable: 0, tax: 0 });
    h.taxable = r2(h.taxable + i.amount);
    h.tax = r2(h.tax + i.tax);
  }

  const doPrint = () => {
    document.body.classList.add('printing-doc');
    window.print();
    window.setTimeout(() => document.body.classList.remove('printing-doc'), 400);
  };

  return (
    <div className="ov print-target" onMouseDown={(e) => { if (e.target === e.currentTarget) openInvoice(null); }}>
      <div className="modal" style={{ width: format === 'pos' ? 'min(420px, 100%)' : 'min(860px, 100%)' }} role="dialog" aria-modal="true">
        <div className="mh">
          <h2>{title} — {v.no}</h2>
          <div className="flex">
            <button className={`btn sm ${format === 'a4' ? 'pri' : ''}`} onClick={() => setFormat('a4')}>A4 GST</button>
            <button className={`btn sm ${format === 'pos' ? 'pri' : ''}`} onClick={() => setFormat('pos')}>80mm POS</button>
            <button className="btn teal sm" onClick={doPrint}><Printer size={14} /> Print</button>
            <button className="btn sm" onClick={() => openInvoice(null)}><X size={14} /></button>
          </div>
        </div>
        <div style={{ padding: 16, background: 'var(--bg)' }}>
          {format === 'pos' ? (
            <div className="pos-paper">
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{co.name}</div>
                {co.address && <div style={{ fontSize: 10.5 }}>{co.address}</div>}
                {co.gstin && <div>GSTIN: {co.gstin}</div>}
                {co.phone && <div>Ph: {co.phone}</div>}
                <div style={{ fontWeight: 700, marginTop: 4 }}>{title}</div>
              </div>
              <hr className="pos-hr" />
              <div className="pos-row"><span>No: {v.no}</span><span>{fmtDate(v.date)}</span></div>
              <div>Party: {party?.name || 'Walk-in'}</div>
              <hr className="pos-hr" />
              {items.map((i, idx) => (
                <div key={idx} style={{ marginBottom: 4 }}>
                  <div><b>{i.name}</b></div>
                  <div className="pos-row"><span>{i.qty} {i.uom} × {i.rate.toFixed(2)} ({i.gst}%)</span><span>{inr(i.amount + i.tax)}</span></div>
                </div>
              ))}
              <hr className="pos-hr" />
              <div className="pos-row"><span>Taxable</span><span>{inr(subTot)}</span></div>
              {isInter ? <div className="pos-row"><span>IGST</span><span>{inr(totTax)}</span></div> : !isNone && (
                <>
                  <div className="pos-row"><span>CGST</span><span>{inr(r2(totTax / 2))}</span></div>
                  <div className="pos-row"><span>SGST</span><span>{inr(r2(totTax - r2(totTax / 2)))}</span></div>
                </>
              )}
              <hr className="pos-hr" />
              <div className="pos-row" style={{ fontSize: 14, fontWeight: 700 }}><span>TOTAL</span><span>{inr(grand)}</span></div>
              {qrUrl && (
                <div style={{ textAlign: 'center', marginTop: 8 }}>
                  <img src={qrUrl} alt="UPI Payment QR" style={{ width: 88, height: 88 }} />
                  <div style={{ fontSize: 10 }}>Scan to pay via UPI</div>
                </div>
              )}
              <div style={{ textAlign: 'center', marginTop: 6, fontSize: 10 }}>Thank you for your business!</div>
            </div>
          ) : (
          <div className="inv-paper">
            <div className="inv-head">
              <div>
                <h2 style={{ margin: '0 0 2px', fontSize: 19, color: '#0f172a' }}>{co.name}</h2>
                {co.address && <div>{co.address}</div>}
                <div>
                  {co.state ? `${STATES[co.state] || co.state} (${co.state})` : ''}
                  {co.phone ? ` · ${co.phone}` : ''}
                  {co.email ? ` · ${co.email}` : ''}
                </div>
                <div>
                  {co.gstin && <><b>GSTIN:</b> {co.gstin} &nbsp;</>}
                  {co.pan && <><b>PAN:</b> {co.pan}</>}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <h2 style={{ margin: 0, fontSize: 18, letterSpacing: '0.06em', color: '#0f172a' }}>{title}</h2>
                <div><b>No:</b> {v.no}</div>
                <div><b>Date:</b> {fmtDate(v.date)}</div>
                {v.dueDate && <div><b>Due:</b> {fmtDate(v.dueDate)}</div>}
                {v.ref && v.ref !== v.no && <div><b>Ref:</b> {v.ref}</div>}
              </div>
            </div>

            <div className="inv-grid">
              <div className="inv-box">
                <h4>Bill To / Party</h4>
                <div><b>{party?.name || 'Walk-in Customer'}</b></div>
                {pm.address && <div>{pm.address}</div>}
                {pm.phone && <div>Ph: {pm.phone}</div>}
                <div>{pm.gstin ? <><b>GSTIN:</b> {pm.gstin}</> : 'Unregistered / B2C'}</div>
              </div>
              <div className="inv-box">
                <h4>Supply Details</h4>
                <div><b>Place of Supply:</b> {STATES[v.pos || ''] || v.pos || '—'} ({v.pos || '—'})</div>
                <div><b>Tax Regime:</b> {isNone ? 'Exempt / No GST' : isInter ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}</div>
                <div><b>Reverse Charge:</b> {v.rcm ? 'Yes' : 'No'} · <b>Status:</b> {billStatus(data, v)}</div>
              </div>
            </div>

            <table className="inv-tbl">
              <thead>
                <tr>
                  <th>#</th><th>Description</th><th>HSN/SAC</th><th className="num">Qty</th><th>UOM</th>
                  <th className="num">Rate</th><th className="num">Disc%</th><th className="num">Taxable</th>
                  <th className="num">GST%</th><th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i, idx) => (
                  <tr key={idx}>
                    <td>{idx + 1}</td>
                    <td><b>{i.name}</b></td>
                    <td>{i.hsn}</td>
                    <td className="num">{i.qty}</td>
                    <td>{i.uom}</td>
                    <td className="num">{inr(i.rate)}</td>
                    <td className="num">{i.disc}%</td>
                    <td className="num">{inr(i.amount)}</td>
                    <td className="num">{i.gst}%</td>
                    <td className="num"><b>{inr(i.amount + i.tax)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="inv-foot">
              <div>
                <table className="inv-tbl">
                  <thead>
                    <tr>
                      <th>HSN/SAC</th>
                      <th className="num">Taxable</th>
                      {isInter ? <th className="num">IGST</th> : <><th className="num">CGST</th><th className="num">SGST</th></>}
                      <th className="num">Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(hsnMap).map((h, idx) => (
                      <tr key={idx}>
                        <td>{h.hsn} ({h.gst}%)</td>
                        <td className="num">{inr(h.taxable)}</td>
                        {isInter ? (
                          <td className="num">{inr(h.tax)}</td>
                        ) : (
                          <>
                            <td className="num">{inr(r2(h.tax / 2))}</td>
                            <td className="num">{inr(r2(h.tax - r2(h.tax / 2)))}</td>
                          </>
                        )}
                        <td className="num">{inr(h.tax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div><b>Amount in words:</b><br />{numToWordsINR(grand)}</div>
              </div>
              <div>
                <table className="inv-tbl">
                  <tbody>
                    <tr><td>Taxable Value</td><td className="num">{inr(subTot)}</td></tr>
                    {isInter ? (
                      <tr><td>IGST</td><td className="num">{inr(totTax)}</td></tr>
                    ) : !isNone && (
                      <>
                        <tr><td>CGST</td><td className="num">{inr(r2(totTax / 2))}</td></tr>
                        <tr><td>SGST</td><td className="num">{inr(r2(totTax - r2(totTax / 2)))}</td></tr>
                      </>
                    )}
                    <tr style={{ background: '#f1f5f9' }}>
                      <td><b>Grand Total</b></td>
                      <td className="num"><b style={{ fontSize: 14 }}>{inr(grand)}</b></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="inv-grid" style={{ marginTop: 12 }}>
              <div className="inv-box" style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4>Bank Details &amp; Terms</h4>
                  {co.bankName && <div><b>{co.bankName}</b></div>}
                  {co.bankAcc && <div>A/c: {co.bankAcc} · IFSC: {co.bankIfsc}</div>}
                  {co.upiId && <div>UPI: {co.upiId}</div>}
                  {co.terms && <div style={{ marginTop: 4, whiteSpace: 'pre-line', fontSize: 10.5, color: '#475569' }}>{co.terms}</div>}
                </div>
                {qrUrl && (
                  <div style={{ textAlign: 'center', flex: 'none' }}>
                    <img src={qrUrl} alt="UPI Payment QR" style={{ width: 92, height: 92, display: 'block' }} />
                    <small style={{ fontSize: 9.5, color: '#475569' }}>Scan to pay via UPI</small>
                  </div>
                )}
              </div>
              <div className="inv-sig">
                <div>For <b>{co.name}</b></div>
                <div style={{ borderTop: '1px solid #94a3b8', paddingTop: 4, marginLeft: 'auto', minWidth: 160 }}>
                  Authorised Signatory
                </div>
              </div>
            </div>
            <div style={{ textAlign: 'center', color: '#64748b', fontSize: 10, marginTop: 10 }}>
              Computer-generated invoice issued via Ledgerline ERP.
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
