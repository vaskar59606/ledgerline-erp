import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { logAndUpdate, useApp } from '../store';
import type { BillRef, JournalLine, TaxMode, Voucher, VoucherItemLine, VoucherType } from '../core/types';
import { ENTRY_VOUCHER_TYPES, STATES, TDS_SECS, VTYPE_META } from '../core/constants';
import {
  accBal, accBy, accName, billPartyAmount, billSettled, isBankCash, nextVchNo, verifyLines,
} from '../core/engine';
import { addDays, drCr, fmtDate, inr, r2, todayISO } from '../core/utils';
import { SearchSelect } from '../components/SearchSelect';

interface DraftItem {
  name: string; hsn: string; qty: number; uom: string;
  rate: number; disc: number; gst: number; godown: string;
}

export function VoucherEntryView() {
  const { data, params, navigate, goBack, updateCompany, openInvoice, toast } = useApp();
  const existing = params.editNo ? data.vch.find((v) => v.no === params.editNo) : undefined;
  const order = params.convertOrder;

  const initType: VoucherType = existing?.type || params.vchType || (order?.kind === 'PO' ? 'Purchase' : order ? 'Sales' : 'Sales');
  const [type, setType] = useState<VoucherType>(initType);
  const meta = VTYPE_META[type];
  const vchNo = existing?.no || nextVchNo(data, meta.pf);

  const [date, setDate] = useState(existing?.date || todayISO());
  const [dueDate, setDueDate] = useState(existing?.dueDate || addDays(todayISO(), 30));
  const [ref, setRef] = useState(existing?.ref || order?.no || '');
  const [party, setParty] = useState(existing?.party || params.prefillParty || order?.party || '');
  const [ledger, setLedger] = useState(() => {
    if (existing && meta.inv) {
      const ln = existing.lines.find((l) => l[0] !== existing.party && !['1310', '1320', '1330', '2110', '2120', '2130', '2340'].includes(l[0]));
      return ln ? ln[0] : (meta.lg || '4001');
    }
    return meta.lg || '4001';
  });
  const [pos, setPos] = useState(existing?.pos || data.co.state || '27');
  const [taxMode, setTaxMode] = useState<TaxMode>(existing?.taxMode || 'INTRA');
  const [rcm, setRcm] = useState(Boolean(existing?.rcm));
  const [tdsSec, setTdsSec] = useState(existing?.tds?.sec || '');
  const [tdsRate, setTdsRate] = useState(existing?.tds?.rate || 0);
  const [narr, setNarr] = useState(existing?.narr || (order ? `Converted from ${order.no}` : ''));

  const [items, setItems] = useState<DraftItem[]>(() => {
    if (existing?.items?.length) {
      return existing.items.map((i) => ({ name: i.name, hsn: i.hsn, qty: i.qty, uom: i.uom, rate: i.rate, disc: i.disc, gst: i.gst, godown: i.godown || data.godowns[0] || 'Main Warehouse' }));
    }
    if (order?.items?.length) {
      return order.items.map((i) => ({ name: i.name, hsn: i.hsn, qty: i.qty, uom: i.uom, rate: i.rate, disc: i.disc || 0, gst: i.gst, godown: data.godowns[0] || 'Main Warehouse' }));
    }
    return [{ name: '', hsn: '', qty: 1, uom: 'Nos', rate: 0, disc: 0, gst: 18, godown: data.godowns[0] || 'Main Warehouse' }];
  });

  /* Bank / Cash voucher state */
  const [bankAcc, setBankAcc] = useState(existing?.bankMeta?.acc || '1002');
  const [bankMode, setBankMode] = useState(existing?.bankMeta?.mode || 'NEFT');
  const [instNo, setInstNo] = useState(existing?.bankMeta?.instNo || '');
  const [amount, setAmount] = useState<string>(() => {
    if (existing && meta.bank) return String(billPartyAmount(existing) || existing.lines[0]?.[1] || existing.lines[0]?.[2] || '');
    return params.prefillAmt ? String(params.prefillAmt) : '';
  });
  const [allocMap, setAllocMap] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    if (existing?.billRefs) existing.billRefs.forEach((b) => { m[b.vchNo] = String(b.amt); });
    if (params.prefillBill && params.prefillAmt) m[params.prefillBill] = String(params.prefillAmt);
    return m;
  });

  /* Journal voucher state */
  const [jLines, setJLines] = useState<{ code: string; dr: string; cr: string }[]>(() => {
    if (existing && meta.jv) {
      return existing.lines.map((l) => ({ code: l[0], dr: l[1] ? String(l[1]) : '', cr: l[2] ? String(l[2]) : '' }));
    }
    return [{ code: params.prefillParty || '', dr: '', cr: '' }, { code: '', dr: '', cr: '' }];
  });
  const [confirmDel, setConfirmDel] = useState(false);

  const switchType = (t: VoucherType) => {
    setType(t);
    const m = VTYPE_META[t];
    if (m.lg) setLedger(m.lg);
    setParty('');
    setAllocMap({});
    setAmount('');
  };

  /* Options for SearchSelect */
  const partyOpts = useMemo(() => {
    const src = meta.inv ? data.acc.filter((a) => a.group === meta.gr) : meta.contra ? data.acc.filter(isBankCash) : data.acc.filter((a) => !isBankCash(a));
    return src.map((a) => ({ value: a.code, label: a.name, hint: `${a.meta?.state ? `${a.meta.state} · ` : ''}${drCr(accBal(data, a.code))}` }));
  }, [data, meta]);

  const allAccOpts = useMemo(
    () => data.acc.map((a) => ({ value: a.code, label: `${a.code} — ${a.name}`, hint: a.group })),
    [data.acc]
  );

  const ledgerOpts = useMemo(
    () => data.acc
      .filter((a) => (meta.gst === 'out' ? ['Sales', 'Direct Income', 'Indirect Income'] : ['Purchases', 'Direct Expenses', 'Indirect Expenses']).includes(a.group))
      .map((a) => ({ value: a.code, label: `${a.code} — ${a.name}`, hint: a.group })),
    [data.acc, meta.gst]
  );

  const bankOpts = useMemo(
    () => data.acc.filter(isBankCash).map((a) => ({ value: a.code, label: a.name, hint: drCr(accBal(data, a.code)) })),
    [data]
  );

  const itemOpts = useMemo(
    () => data.items.map((it) => ({ value: it.name, label: it.name, hint: `${it.hsn} · ${inr(it.rate)}` })),
    [data.items]
  );

  /* Open bills for Agst Ref allocation */
  const openBills = useMemo(() => {
    if (!meta.bank || meta.contra || !party) return [];
    const target: VoucherType = type === 'Receipt' ? 'Sales' : 'Purchase';
    return data.vch
      .filter((v) => v.type === target && v.party === party)
      .map((v) => {
        const tot = billPartyAmount(v);
        const already = billSettled(data, v.no) - (existing?.billRefs?.filter((r) => r.vchNo === v.no).reduce((s, r) => s + r.amt, 0) || 0);
        return { v, pend: r2(tot - already) };
      })
      .filter((b) => b.pend > 0.01);
  }, [data, meta, type, party, existing]);

  /* Auto-update POS & Tax Mode on party pick */
  const handlePartyChange = (code: string) => {
    setParty(code);
    const p = accBy(data, code);
    if (meta.inv && p?.meta) {
      if (p.meta.state) {
        setPos(p.meta.state);
        setTaxMode(p.meta.state === data.co.state ? 'INTRA' : 'INTER');
      }
      if (!existing && p.meta.creditDays) setDueDate(addDays(date, p.meta.creditDays));
    }
    setAllocMap({});
  };

  /* Compute totals & live double-entry preview */
  const calc = useMemo(() => {
    let subTotal = 0;
    let discount = 0;
    let taxable = 0;
    let tax = 0;
    let tdsAmt = 0;
    const itemLines: VoucherItemLine[] = [];
    const lines: JournalLine[] = [];

    if (meta.inv) {
      for (const it of items) {
        const gross = r2(it.qty * it.rate);
        const disc = r2((gross * it.disc) / 100);
        const amt = r2(gross - disc);
        const tx = taxMode === 'NONE' ? 0 : r2((amt * it.gst) / 100);
        subTotal += gross; discount += disc; taxable += amt; tax += tx;
        if (it.name.trim()) {
          itemLines.push({ name: it.name.trim(), hsn: it.hsn, qty: it.qty, uom: it.uom, rate: it.rate, disc: it.disc, gst: taxMode === 'NONE' ? 0 : it.gst, amount: amt, tax: tx, godown: it.godown });
        }
      }
      subTotal = r2(subTotal); discount = r2(discount); taxable = r2(taxable); tax = r2(tax);
      if (type === 'Purchase' && tdsSec && tdsRate > 0) tdsAmt = r2((taxable * tdsRate) / 100);
      const half1 = r2(tax / 2);
      const half2 = r2(tax - half1);
      const grossTotal = r2(taxable + tax);
      const partyTotal = r2(grossTotal - tdsAmt);
      const isOut = meta.gst === 'out';
      const cg = isOut ? '2110' : '1310';
      const sg = isOut ? '2120' : '1320';
      const ig = isOut ? '2130' : '1330';

      if (party && ledger && grossTotal > 0) {
        if (meta.dir > 0) {
          lines.push([party, partyTotal, 0], [ledger, 0, taxable]);
          if (taxMode === 'INTER' && tax > 0) lines.push([ig, 0, tax]);
          else if (taxMode === 'INTRA' && tax > 0) lines.push([cg, 0, half1], [sg, 0, half2]);
        } else {
          lines.push([ledger, taxable, 0]);
          if (taxMode === 'INTER' && tax > 0) lines.push([ig, tax, 0]);
          else if (taxMode === 'INTRA' && tax > 0) lines.push([cg, half1, 0], [sg, half2, 0]);
          lines.push([party, 0, partyTotal]);
          if (tdsAmt > 0) lines.push(['2340', 0, tdsAmt]);
        }
      }
      return { subTotal, discount, taxable, tax, half1, half2, tdsAmt, total: partyTotal, itemLines, lines: lines.filter((l) => l[1] > 0 || l[2] > 0) };
    }

    if (meta.bank) {
      const amt = r2(Number(amount) || 0);
      if (bankAcc && party && amt > 0) {
        if (meta.dir > 0) lines.push([bankAcc, amt, 0], [party, 0, amt]);
        else lines.push([party, amt, 0], [bankAcc, 0, amt]);
      }
      return { subTotal: amt, discount: 0, taxable: amt, tax: 0, half1: 0, half2: 0, tdsAmt: 0, total: amt, itemLines: [], lines };
    }

    let jDr = 0;
    let jCr = 0;
    for (const jl of jLines) {
      const dr = r2(Number(jl.dr) || 0);
      const cr = r2(Number(jl.cr) || 0);
      jDr += dr; jCr += cr;
      if (jl.code && (dr || cr)) lines.push([jl.code, dr, cr]);
    }
    return { subTotal: r2(jDr), discount: 0, taxable: r2(jCr), tax: 0, half1: 0, half2: 0, tdsAmt: 0, total: r2(jDr), itemLines: [], lines, jDr: r2(jDr), jCr: r2(jCr) };
  }, [meta, items, taxMode, type, tdsSec, tdsRate, party, ledger, amount, bankAcc, jLines]);

  const onSave = async () => {
    const err = verifyLines(data, calc.lines);
    if (err) { toast(err); return; }
    if (meta.inv && !party) { toast('Select a party account'); return; }
    if (meta.bank && bankAcc === party) { toast('From and To accounts cannot match'); return; }

    const billRefs: BillRef[] = meta.bank && !meta.contra
      ? Object.entries(allocMap).map(([bno, val]) => ({ vchNo: bno, amt: r2(Number(val) || 0), type: 'Agst Ref' as const })).filter((r) => r.amt > 0)
      : existing?.billRefs || [];

    const rec: Voucher = {
      no: vchNo,
      type,
      date,
      dueDate: meta.inv ? dueDate : undefined,
      ref: ref.trim() || vchNo,
      party: meta.contra ? undefined : (party || existing?.party),
      pos: meta.inv ? pos : undefined,
      taxMode: meta.inv ? taxMode : undefined,
      rcm: meta.inv ? rcm : undefined,
      items: meta.inv ? calc.itemLines : (existing?.items || []),
      tds: type === 'Purchase' && tdsSec && calc.tdsAmt > 0 ? { sec: tdsSec, rate: tdsRate, base: calc.taxable, amt: calc.tdsAmt, acc: '2340' } : null,
      billRefs,
      bankMeta: meta.bank
        ? { acc: bankAcc, mode: bankMode, instNo: instNo.trim(), instDate: date, clearedDate: existing?.bankMeta?.clearedDate || (bankMode === 'Cash' ? date : '') }
        : (existing?.bankMeta || {}),
      narr: narr.trim() || type,
      lines: calc.lines,
    };

    await updateCompany((d) => {
      if (existing) {
        const idx = d.vch.findIndex((x) => x.no === existing.no);
        if (idx >= 0) d.vch[idx] = rec;
        return logAndUpdate(d, 'EDIT', vchNo, `${type} updated · ${inr(calc.total)}`);
      }
      d.vch.push(rec);
      if (order) {
        const o = d.orders.find((x) => x.no === order.no);
        if (o) { o.status = 'Converted'; o.linkedVchNo = vchNo; }
      }
      return logAndUpdate(d, 'CREATE', vchNo, `${type} posted · ${inr(calc.total)}`);
    });

    toast(`${vchNo} ${existing ? 'updated' : 'posted'} · ${inr(calc.total)}`);
    if (['Sales', 'Credit Note', 'Debit Note'].includes(type) && !existing) {
      navigate('inv');
      openInvoice(vchNo);
    } else {
      navigate(type === 'Purchase' ? 'bills' : type === 'Sales' ? 'inv' : type === 'Credit Note' ? 'cn' : type === 'Debit Note' ? 'dn' : type === 'Journal' ? 'jv' : 'day');
    }
  };

  const onDelete = useCallback(async () => {
    if (!existing) return;
    if (!confirmDel) { setConfirmDel(true); toast('Press Delete or Alt+D again to confirm deletion'); return; }
    const no = existing.no;
    await updateCompany((d) => {
      d.vch = d.vch.filter((x) => x.no !== no);
      return logAndUpdate(d, 'DELETE', no, `${existing.type} removed from voucher entry`);
    });
    toast(`Voucher ${no} deleted`);
    navigate(type === 'Purchase' ? 'bills' : type === 'Sales' ? 'inv' : type === 'Credit Note' ? 'cn' : type === 'Debit Note' ? 'dn' : type === 'Journal' ? 'jv' : type === 'Payroll' ? 'pay' : 'day');
  }, [existing, confirmDel, updateCompany, toast, navigate, type]);

  useEffect(() => {
    if (!existing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void onDelete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [existing, onDelete]);

  return (
    <div>
      <div className="flex mb" style={{ alignItems: 'baseline', gap: 10 }}>
        <h1 style={{ margin: 0 }}>{existing ? `Alter ${existing.no} (${type})` : `${type} Voucher`}</h1>
        {existing && <span className="badge warn">Voucher Alteration</span>}
      </div>
      <p className="sub">Keyboard-first double-entry voucher with live Dr/Cr preview and automatic GST/TDS posting.</p>

      {!existing && (
        <div className="tabs">
          {ENTRY_VOUCHER_TYPES.map((t) => (
            <button key={t} className={`btn sm ${t === type ? 'pri' : ''}`} onClick={() => switchType(t)}>
              {t} <kbd>{VTYPE_META[t].k}</kbd>
            </button>
          ))}
        </div>
      )}

      <div className="card flush">
        <div className="row" style={{ paddingBottom: 0 }}>
          <div className="fld"><label>Voucher No.</label><input className="in mono" readOnly value={vchNo} /></div>
          <div className="fld"><label>Date <kbd>F2</kbd></label><input type="date" className="in" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          {meta.inv && <div className="fld"><label>Due Date</label><input type="date" className="in" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>}
          <div className="fld"><label>Ref / Inv No.</label><input className="in" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Optional" /></div>
        </div>

        {meta.inv && (
          <>
            <div className="row">
              <div className="fld" style={{ flex: 2 }}>
                <label>{meta.pl}</label>
                <SearchSelect options={partyOpts} value={party} onChange={handlePartyChange} placeholder="Search party…" />
                {party && <small className="muted">Bal: {drCr(accBal(data, party))}{accBy(data, party)?.meta?.gstin ? ` · GSTIN ${accBy(data, party)?.meta?.gstin}` : ''}</small>}
              </div>
              <div className="fld" style={{ flex: 2 }}>
                <label>{meta.ls}</label>
                <SearchSelect options={ledgerOpts} value={ledger} onChange={setLedger} placeholder="Select ledger…" />
              </div>
              <div className="fld">
                <label>Place of Supply</label>
                <select className="in" value={pos} onChange={(e) => { setPos(e.target.value); if (taxMode !== 'NONE') setTaxMode(e.target.value === data.co.state ? 'INTRA' : 'INTER'); }}>
                  {Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{k} - {v}</option>)}
                </select>
              </div>
              <div className="fld">
                <label>Tax Regime</label>
                <select className="in" value={taxMode} onChange={(e) => setTaxMode(e.target.value as TaxMode)}>
                  <option value="INTRA">CGST + SGST</option>
                  <option value="INTER">IGST</option>
                  <option value="NONE">No GST</option>
                </select>
              </div>
            </div>

            <div className="wrap" style={{ padding: '0 12px' }}>
              <table className="tbl lines">
                <thead>
                  <tr>
                    <th style={{ width: '24%' }}>Item / Service</th>
                    <th style={{ width: '9%' }}>HSN</th>
                    <th style={{ width: '8%' }} className="num">Qty</th>
                    <th style={{ width: '7%' }}>UOM</th>
                    <th style={{ width: '11%' }} className="num">Rate</th>
                    <th style={{ width: '7%' }} className="num">Disc%</th>
                    <th style={{ width: '7%' }} className="num">GST%</th>
                    <th style={{ width: '12%' }}>Godown</th>
                    <th style={{ width: '11%' }} className="num">Taxable</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => {
                    const gross = r2(it.qty * it.rate);
                    const amt = r2(gross - (gross * it.disc) / 100);
                    return (
                      <tr key={idx}>
                        <td>
                          <SearchSelect
                            options={itemOpts}
                            value={it.name}
                            placeholder="Search item…"
                            onChange={(nm) => {
                              const found = data.items.find((x) => x.name === nm);
                              setItems((prev) => prev.map((row, i) => i === idx ? {
                                ...row, name: nm, hsn: found?.hsn || row.hsn, uom: found?.uom || row.uom,
                                rate: found ? (type === 'Purchase' || type === 'Debit Note' ? found.purchaseRate || found.rate : found.rate) : row.rate,
                                gst: found?.gst ?? row.gst, godown: found?.godown || row.godown,
                              } : row));
                            }}
                          />
                        </td>
                        <td><input className="in mono" value={it.hsn} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, hsn: e.target.value } : r))} /></td>
                        <td><input type="number" step="any" min="0" className="in num" value={it.qty} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, qty: Number(e.target.value) || 0 } : r))} /></td>
                        <td><input className="in" value={it.uom} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, uom: e.target.value } : r))} /></td>
                        <td><input type="number" step="0.01" min="0" className="in num" value={it.rate} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, rate: Number(e.target.value) || 0 } : r))} /></td>
                        <td><input type="number" step="0.1" min="0" max="100" className="in num" value={it.disc} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, disc: Number(e.target.value) || 0 } : r))} /></td>
                        <td><input type="number" step="0.5" min="0" className="in num" value={it.gst} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, gst: Number(e.target.value) || 0 } : r))} /></td>
                        <td>
                          <select className="in" value={it.godown} onChange={(e) => setItems((p) => p.map((r, i) => i === idx ? { ...r, godown: e.target.value } : r))}>
                            {data.godowns.map((g) => <option key={g}>{g}</option>)}
                          </select>
                        </td>
                        <td className="num">{inr(amt)}</td>
                        <td><button className="btn sm" type="button" onClick={() => items.length > 1 && setItems((p) => p.filter((_, i) => i !== idx))}><Trash2 size={12} /></button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex" style={{ padding: '8px 14px' }}>
              <button className="btn sm" type="button" onClick={() => setItems((p) => [...p, { name: '', hsn: '', qty: 1, uom: 'Nos', rate: 0, disc: 0, gst: 18, godown: data.godowns[0] || 'Main Warehouse' }])}><Plus size={13} /> Add row</button>
              <label className="flex muted" style={{ fontSize: 12, marginLeft: 10 }}>
                <input type="checkbox" checked={rcm} onChange={(e) => setRcm(e.target.checked)} /> Reverse Charge (RCM)
              </label>
            </div>

            {type === 'Purchase' && (
              <div className="row" style={{ paddingTop: 0 }}>
                <div className="fld" style={{ flex: 2 }}>
                  <label>TDS Section (optional)</label>
                  <select className="in" value={tdsSec} onChange={(e) => { setTdsSec(e.target.value); setTdsRate(TDS_SECS[e.target.value].rate); }}>
                    {Object.entries(TDS_SECS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <div className="fld" style={{ maxWidth: 120 }}><label>TDS %</label><input type="number" step="0.1" className="in num" value={tdsRate} onChange={(e) => setTdsRate(Number(e.target.value) || 0)} /></div>
                <div className="fld" style={{ maxWidth: 150 }}><label>TDS Amt</label><input className="in num" readOnly value={inr(calc.tdsAmt)} /></div>
              </div>
            )}

            <div className="row" style={{ paddingTop: 0 }}>
              <div className="fld"><label>Narration</label><input className="in" value={narr} onChange={(e) => setNarr(e.target.value)} placeholder="Optional notes / terms" /></div>
            </div>
            <div className="tot">
              <div><span>Sub-total</span><b className="num">{inr(calc.subTotal)}</b></div>
              <div><span>Discount</span><b className="num">− {inr(calc.discount)}</b></div>
              {taxMode === 'INTRA' && (
                <>
                  <div><span>{meta.gst === 'out' ? 'Output' : 'Input'} CGST</span><b className="num">{inr(calc.half1)}</b></div>
                  <div><span>{meta.gst === 'out' ? 'Output' : 'Input'} SGST</span><b className="num">{inr(calc.half2)}</b></div>
                </>
              )}
              {taxMode === 'INTER' && <div><span>{meta.gst === 'out' ? 'Output' : 'Input'} IGST</span><b className="num">{inr(calc.tax)}</b></div>}
              {type === 'Purchase' && calc.tdsAmt > 0 && <div><span>Less: TDS Payable</span><b className="num bad-txt">− {inr(calc.tdsAmt)}</b></div>}
              <div className="g"><span>Total</span><span className="num">{inr(calc.total)}</span></div>
            </div>
          </>
        )}

        {meta.bank && (
          <>
            <div className="row">
              <div className="fld" style={{ flex: 2 }}>
                <label>{meta.ta}</label>
                <SearchSelect options={bankOpts} value={bankAcc} onChange={setBankAcc} />
                {bankAcc && <small className="muted">Bal: {drCr(accBal(data, bankAcc))}</small>}
              </div>
              <div className="fld" style={{ flex: 2 }}>
                <label>{meta.ra}</label>
                <SearchSelect options={partyOpts} value={party} onChange={handlePartyChange} placeholder="Search party / ledger…" />
                {party && <small className="muted">Bal: {drCr(accBal(data, party))}</small>}
              </div>
              <div className="fld"><label>Amount (₹)</label><input type="number" step="0.01" min="0" className="in num" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
              <div className="fld">
                <label>Mode</label>
                <select className="in" value={bankMode} onChange={(e) => setBankMode(e.target.value as 'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'Cheque' | 'Cash' | 'Card')}>
                  {['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash', 'Card'].map((m) => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="fld"><label>UTR / Cheque No.</label><input className="in" value={instNo} onChange={(e) => setInstNo(e.target.value)} /></div>
            </div>
            {openBills.length > 0 && (
              <div className="bill-box">
                <div className="bh">
                  <span>Allocate against pending {type === 'Receipt' ? 'Invoices' : 'Bills'} (Agst Ref)</span>
                  <button
                    type="button" className="btn sm"
                    onClick={() => {
                      let rem = r2(Number(amount) || 0);
                      const next: Record<string, string> = {};
                      let totalAlloc = 0;
                      for (const b of openBills) {
                        const take = rem > 0 ? Math.min(rem, b.pend) : b.pend;
                        if (take > 0) { next[b.v.no] = String(r2(take)); totalAlloc += take; if (rem > 0) rem = r2(rem - take); }
                      }
                      setAllocMap(next);
                      if (!amount || Number(amount) < totalAlloc) setAmount(String(r2(totalAlloc)));
                    }}
                  >
                    Auto-allocate
                  </button>
                </div>
                <div className="wrap">
                  <table className="tbl">
                    <thead><tr><th>Bill no.</th><th>Date</th><th>Due</th><th className="num">Pending</th><th className="num" style={{ width: 140 }}>Settle (₹)</th></tr></thead>
                    <tbody>
                      {openBills.map((b) => (
                        <tr key={b.v.no}>
                          <td className="mono">{b.v.no}</td>
                          <td>{fmtDate(b.v.date)}</td>
                          <td>{fmtDate(b.v.dueDate)}</td>
                          <td className="num">{inr(b.pend)}</td>
                          <td>
                            <input
                              type="number" min="0" max={b.pend} step="0.01" className="in num"
                              value={allocMap[b.v.no] || ''}
                              onChange={(e) => {
                                const next = { ...allocMap, [b.v.no]: e.target.value };
                                setAllocMap(next);
                                const sum = r2(Object.values(next).reduce((s, v) => s + (Number(v) || 0), 0));
                                if (sum > 0 && (!amount || Number(amount) < sum)) setAmount(String(sum));
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="row" style={{ paddingTop: 0 }}>
              <div className="fld"><label>Narration</label><input className="in" value={narr} onChange={(e) => setNarr(e.target.value)} /></div>
            </div>
            <div className="tot"><div className="g"><span>Total</span><span className="num">{inr(calc.total)}</span></div></div>
          </>
        )}

        {meta.jv && (
          <>
            <div className="row" style={{ paddingTop: 0 }}>
              <div className="fld"><label>Narration</label><input className="in" value={narr} onChange={(e) => setNarr(e.target.value)} placeholder="Purpose of adjustment entry" /></div>
            </div>
            <div className="wrap" style={{ padding: '0 12px' }}>
              <table className="tbl lines">
                <thead><tr><th style={{ width: '54%' }}>Account</th><th className="num" style={{ width: '20%' }}>Debit (₹)</th><th className="num" style={{ width: '20%' }}>Credit (₹)</th><th /></tr></thead>
                <tbody>
                  {jLines.map((jl, idx) => (
                    <tr key={idx}>
                      <td><SearchSelect options={allAccOpts} value={jl.code} onChange={(c) => setJLines((p) => p.map((r, i) => i === idx ? { ...r, code: c } : r))} placeholder="Search ledger…" /></td>
                      <td><input type="number" step="0.01" min="0" className="in num" value={jl.dr} onChange={(e) => setJLines((p) => p.map((r, i) => i === idx ? { ...r, dr: e.target.value, cr: e.target.value ? '' : r.cr } : r))} /></td>
                      <td><input type="number" step="0.01" min="0" className="in num" value={jl.cr} onChange={(e) => setJLines((p) => p.map((r, i) => i === idx ? { ...r, cr: e.target.value, dr: e.target.value ? '' : r.dr } : r))} /></td>
                      <td><button className="btn sm" type="button" onClick={() => jLines.length > 2 && setJLines((p) => p.filter((_, i) => i !== idx))}><Trash2 size={12} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ padding: '8px 14px' }}>
              <button className="btn sm" type="button" onClick={() => setJLines((p) => [...p, { code: '', dr: '', cr: '' }])}><Plus size={13} /> Add row</button>
            </div>
            <div className="tot">
              <div><span>Total Debit</span><b className="num">{inr(calc.jDr || 0)}</b></div>
              <div><span>Total Credit</span><b className="num">{inr(calc.jCr || 0)}</b></div>
              <div className="g">
                <span className={Math.abs((calc.jDr || 0) - (calc.jCr || 0)) < 0.01 && (calc.jDr || 0) > 0 ? 'ok-txt' : 'bad-txt'}>
                  {Math.abs((calc.jDr || 0) - (calc.jCr || 0)) < 0.01 && (calc.jDr || 0) > 0 ? 'Balanced' : 'Difference'}
                </span>
                <span className="num">{inr(Math.abs((calc.jDr || 0) - (calc.jCr || 0)))}</span>
              </div>
            </div>
          </>
        )}

        <div className="wrap" style={{ padding: '0 14px 10px' }}>
          <table className="tbl">
            <thead><tr><th>Live Double-Entry Preview</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
            <tbody>
              {calc.lines.length ? calc.lines.map((l, i) => (
                <tr key={i}>
                  <td>{l[1] > 0 ? 'Dr' : 'Cr'} &nbsp;{accName(data, l[0])}</td>
                  <td className="num">{l[1] > 0 ? inr(l[1]) : ''}</td>
                  <td className="num">{l[2] > 0 ? inr(l[2]) : ''}</td>
                </tr>
              )) : <tr><td colSpan={3} className="muted">Entries appear automatically as you complete the voucher.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="mf">
          {existing && (
            <button
              className="btn bad"
              type="button"
              style={{ marginRight: 'auto' }}
              onClick={() => void onDelete()}
            >
              <Trash2 size={14} /> {confirmDel ? 'Confirm Delete?' : 'Delete Voucher'} <kbd>Alt+D</kbd>
            </button>
          )}
          {existing && ['Sales', 'Credit Note', 'Debit Note'].includes(type) && (
            <button className="btn" type="button" onClick={() => openInvoice(existing.no)}><Printer size={14} /> Print Invoice</button>
          )}
          <button className="btn" type="button" onClick={goBack}>Cancel <kbd>Esc</kbd></button>
          <button className="btn pri" type="button" onClick={() => void onSave()}>{existing ? 'Update Voucher' : 'Accept & Post'}</button>
        </div>
      </div>
    </div>
  );
}
