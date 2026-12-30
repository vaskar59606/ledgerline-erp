import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { logAndUpdate, useApp } from '../store';
import type { Item, OrderType } from '../core/types';
import { accName, nextVchNo, stockSummary } from '../core/engine';
import { addDays, fmtDate, inr, r2, todayISO, uid } from '../core/utils';
import { SearchSelect } from '../components/SearchSelect';

export function StockView() {
  const { data, params, navigate } = useApp();
  const [godown, setGodown] = useState('');
  const [selItem, setSelItem] = useState(params.itemName || '');
  const list = useMemo(() => stockSummary(data, godown), [data, godown]);

  if (selItem) {
    const s = list.find((x) => x.name === selItem);
    if (s) {
      let run = s.openQty;
      return (
        <div>
          <div className="flex mb">
            <button className="btn sm" onClick={() => setSelItem('')}>← Stock Summary</button>
            <h1 style={{ margin: 0 }}>{s.name}</h1>
            <span className="muted">HSN {s.hsn} · {s.uom} · {s.godown}</span>
          </div>
          <div className="cards">
            <div className="card"><div className="k">Opening Qty</div><div className="v">{s.openQty} {s.uom}</div></div>
            <div className="card"><div className="k">Inward</div><div className="v ok-txt">+{s.inQty}</div></div>
            <div className="card"><div className="k">Outward</div><div className="v bad-txt">−{s.outQty}</div></div>
            <div className="card"><div className="k">Closing Qty</div><div className="v">{s.closeQty} {s.uom}</div><small className="muted">Avg {inr(s.avgRate)} · Value {inr(s.closeVal)}</small></div>
          </div>
          <div className="card flush">
            <div className="wrap">
              <table className="tbl">
                <thead><tr><th>Date</th><th>Voucher</th><th>Type</th><th>Party</th><th>Godown</th><th className="num">In</th><th className="num">Out</th><th className="num">Rate</th><th className="num">Balance</th></tr></thead>
                <tbody>
                  <tr className="grp-row"><td /><td>Opening</td><td /><td /><td>{s.godown}</td><td /><td /><td /><td className="num">{run}</td></tr>
                  {s.moves.map((m, i) => {
                    run = r2(run + m.inQty - m.outQty);
                    return (
                      <tr key={i}>
                        <td>{fmtDate(m.date)}</td>
                        <td><button className="lk mono" onClick={() => navigate('vch', { editNo: m.no })}>{m.no}</button></td>
                        <td>{m.type}</td><td>{m.party}</td><td>{m.godown}</td>
                        <td className="num ok-txt">{m.inQty || ''}</td><td className="num bad-txt">{m.outQty || ''}</td>
                        <td className="num">{inr(m.rate)}</td><td className="num"><b>{run}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }
  }

  const totVal = r2(list.reduce((s, x) => s + x.closeVal, 0));
  const lowCnt = list.filter((x) => x.low).length;

  return (
    <div>
      <div className="flex mb">
        <div><h1>Stock Summary &amp; Godowns</h1><p className="sub" style={{ margin: 0 }}>Weighted-average valuation computed live from opening stock and item vouchers.</p></div>
        <div className="sp" />
        <select className="in" style={{ maxWidth: 180 }} value={godown} onChange={(e) => setGodown(e.target.value)}>
          <option value="">All Godowns</option>
          {data.godowns.map((g) => <option key={g}>{g}</option>)}
        </select>
        <button className="btn" onClick={() => navigate('items')}>Items Master</button>
        <button className="btn pri" onClick={() => navigate('order-new', { orderKind: 'PO' })}>+ PO</button>
      </div>
      <div className="cards">
        <div className="card"><div className="k">SKUs</div><div className="v">{list.length}</div></div>
        <div className="card"><div className="k">Closing Stock Value</div><div className="v">{inr(totVal)}</div></div>
        <div className="card"><div className="k">Low Stock Alerts</div><div className={`v ${lowCnt ? 'bad-txt' : 'ok-txt'}`}>{lowCnt}</div></div>
      </div>
      <div className="card flush">
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Item</th><th>HSN</th><th>Godown</th><th>UOM</th><th className="num">Open</th><th className="num">In</th><th className="num">Out</th><th className="num">Close</th><th className="num">Avg Rate</th><th className="num">Value</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.name}>
                  <td><button className="lk" onClick={() => setSelItem(x.name)}>{x.name}</button></td>
                  <td className="mono">{x.hsn}</td><td>{x.godown}</td><td>{x.uom}</td>
                  <td className="num">{x.openQty}</td><td className="num ok-txt">{x.inQty}</td><td className="num bad-txt">{x.outQty}</td>
                  <td className="num"><b>{x.closeQty}</b></td><td className="num">{inr(x.avgRate)}</td><td className="num"><b>{inr(x.closeVal)}</b></td>
                  <td><span className={`badge ${x.isSvc ? 'info' : x.closeQty < 0 ? 'bad' : x.low ? 'warn' : 'ok'}`}>{x.isSvc ? 'Service' : x.closeQty < 0 ? 'Negative' : x.low ? 'Low Stock' : 'OK'}</span></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={9}>Total Stock Value</td><td className="num">{inr(totVal)}</td><td /></tr></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ItemsView() {
  const { data, updateCompany, navigate, toast } = useApp();
  const [editId, setEditId] = useState<string | null>(null);
  const blank: Omit<Item, 'id'> = { name: '', sku: '', hsn: '', uom: 'Nos', rate: 0, purchaseRate: 0, gst: 18, openQty: 0, openRate: 0, reorder: 0, godown: data.godowns[0] || 'Main Warehouse', batchNo: '', expiryDate: '' };
  const [form, setForm] = useState<Omit<Item, 'id'>>(blank);

  const isItemUsed = (itemName: string) =>
    data.vch.some((v) => (v.items || []).some((i) => i.name.trim().toLowerCase() === itemName.trim().toLowerCase()));
  const editingItem = editId ? data.items.find((x) => x.id === editId) : undefined;
  const isEditUsed = Boolean(editingItem && isItemUsed(editingItem.name));

  const save = async () => {
    if (!form.name.trim()) { toast('Enter an item name'); return; }
    if (data.items.some((x) => x.name.toLowerCase() === form.name.trim().toLowerCase() && x.id !== editId)) { toast('Item already exists'); return; }
    await updateCompany((d) => {
      if (editId) {
        const idx = d.items.findIndex((x) => x.id === editId);
        if (idx >= 0) {
          const prev = d.items[idx];
          const used = d.vch.some((v) => (v.items || []).some((i) => i.name.trim().toLowerCase() === prev.name.trim().toLowerCase()));
          d.items[idx] = {
            ...form,
            name: form.name.trim(),
            openQty: used ? prev.openQty : form.openQty,
            openRate: used ? prev.openRate : form.openRate,
            id: editId,
          };
        }
      } else {
        d.items.push({ ...form, name: form.name.trim(), id: uid('it') });
      }
      return d;
    });
    toast(editId ? 'Item updated' : 'Item added');
    setEditId(null);
    setForm(blank);
  };

  return (
    <div>
      <h1>Items Master</h1>
      <p className="sub">Manage products &amp; services (SAC 99xx treated as services). Once vouchers exist, adjust stock via Purchase/Sales vouchers.</p>
      <div className="card flush mb">
        <div className="row">
          <div className="fld" style={{ flex: 2 }}><label>Name</label><input className="in" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="fld"><label>HSN/SAC</label><input className="in mono" value={form.hsn} onChange={(e) => setForm({ ...form, hsn: e.target.value })} /></div>
          <div className="fld" style={{ maxWidth: 85 }}><label>UOM</label><input className="in" value={form.uom} onChange={(e) => setForm({ ...form, uom: e.target.value })} /></div>
          <div className="fld"><label>Sale Rate</label><input type="number" className="in num" value={form.rate} onChange={(e) => setForm({ ...form, rate: Number(e.target.value) || 0 })} /></div>
          <div className="fld"><label>Cost Rate</label><input type="number" className="in num" value={form.purchaseRate} onChange={(e) => setForm({ ...form, purchaseRate: Number(e.target.value) || 0 })} /></div>
          <div className="fld" style={{ maxWidth: 80 }}><label>GST%</label><input type="number" className="in num" value={form.gst} onChange={(e) => setForm({ ...form, gst: Number(e.target.value) || 0 })} /></div>
          <div className="fld"><label>Open Qty</label><input type="number" className="in num" value={form.openQty} disabled={isEditUsed} title={isEditUsed ? 'Locked because vouchers exist — adjust stock via voucher' : undefined} onChange={(e) => setForm({ ...form, openQty: Number(e.target.value) || 0 })} /></div>
          <div className="fld"><label>Open Rate</label><input type="number" className="in num" value={form.openRate} disabled={isEditUsed} title={isEditUsed ? 'Locked because vouchers exist — adjust stock via voucher' : undefined} onChange={(e) => setForm({ ...form, openRate: Number(e.target.value) || 0 })} /></div>
          <div className="fld"><label>Reorder</label><input type="number" className="in num" value={form.reorder} onChange={(e) => setForm({ ...form, reorder: Number(e.target.value) || 0 })} /></div>
          <div className="fld"><label>Godown</label><select className="in" value={form.godown} onChange={(e) => setForm({ ...form, godown: e.target.value })}>{data.godowns.map((g) => <option key={g}>{g}</option>)}</select></div>
          <div className="fld"><label>Batch No.</label><input className="in mono" value={form.batchNo || ''} onChange={(e) => setForm({ ...form, batchNo: e.target.value })} placeholder="Optional" /></div>
          <div className="fld"><label>Expiry Date</label><input type="date" className="in" value={form.expiryDate || ''} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></div>
          <div className="fld" style={{ flex: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            <button className="btn pri" onClick={() => void save()}>{editId ? 'Update' : 'Add'}</button>
            {editId && <button className="btn" onClick={() => { setEditId(null); setForm(blank); }}>Cancel</button>}
          </div>
        </div>
        {isEditUsed && (
          <div className="note warn" style={{ margin: '0 16px 14px' }}>
            <span>Opening stock is locked because vouchers reference this item. Adjust stock quantities via a voucher.</span>
            <button className="btn sm" onClick={() => navigate('vch', { vchType: 'Purchase' })}>Open Voucher (F9) →</button>
          </div>
        )}
      </div>
      <div className="card flush">
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>HSN/SAC</th><th>UOM</th><th>Godown</th><th className="num">Sale</th><th className="num">Cost</th><th className="num">GST%</th><th className="num">Open</th><th className="num">Reorder</th><th></th></tr></thead>
            <tbody>
              {data.items.map((it) => {
                const used = isItemUsed(it.name);
                return (
                <tr key={it.id}>
                  <td><button className="lk" onClick={() => navigate('stock', { itemName: it.name })}>{it.name}</button></td>
                  <td className="mono">{it.hsn}</td><td>{it.uom}</td><td>{it.godown}</td>
                  <td className="num">{inr(it.rate)}</td><td className="num">{inr(it.purchaseRate)}</td>
                  <td className="num">{it.gst}%</td><td className="num">{it.openQty}</td><td className="num">{it.reorder}</td>
                  <td className="num">
                    <button className="btn sm" onClick={() => { setEditId(it.id); setForm({ ...it }); }}>Edit</button>{' '}
                    {!used && <button className="btn sm bad" onClick={() => void updateCompany((d) => { d.items = d.items.filter((x) => x.id !== it.id); return d; })}>Del</button>}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function OrdersView() {
  const { data, navigate, updateCompany, toast } = useApp();
  const [kindFilter, setKindFilter] = useState('');
  const orders = data.orders.filter((o) => !kindFilter || o.kind === kindFilter);

  return (
    <div>
      <div className="flex mb">
        <div><h1>Orders, Quotes &amp; Delivery Notes</h1><p className="sub" style={{ margin: 0 }}>Convert Purchase Orders to Bills or Quotations/Delivery Notes to Sales Invoices in one click.</p></div>
        <div className="sp" />
        <button className="btn" onClick={() => navigate('order-new', { orderKind: 'Quotation' })}>+ Quotation</button>
        <button className="btn" onClick={() => navigate('order-new', { orderKind: 'Delivery Note' })}>+ Delivery Note</button>
        <button className="btn pri" onClick={() => navigate('order-new', { orderKind: 'PO' })}>+ Purchase Order</button>
      </div>
      <div className="card flush">
        <div className="ph">
          <select className="in" style={{ maxWidth: 170 }} value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
            <option value="">All Documents</option>
            <option>PO</option><option>Quotation</option><option>Delivery Note</option>
          </select>
        </div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>No.</th><th>Kind</th><th>Date</th><th>Party</th><th className="num">Items</th><th className="num">Est. Total</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {orders.length ? orders.map((o) => {
                const tot = r2(o.items.reduce((s, i) => {
                  const net = i.qty * i.rate * (1 - (i.disc || 0) / 100);
                  return s + net * (1 + i.gst / 100);
                }, 0));
                return (
                  <tr key={o.no}>
                    <td className="mono"><b>{o.no}</b></td>
                    <td>{o.kind}</td>
                    <td>{fmtDate(o.date)}</td>
                    <td>{accName(data, o.party)}</td>
                    <td className="num">{o.items.length}</td>
                    <td className="num">{inr(tot)}</td>
                    <td><span className={`badge ${o.status}`}>{o.status}</span>{o.linkedVchNo && <> <button className="lk mono" onClick={() => navigate('vch', { editNo: o.linkedVchNo })}>{o.linkedVchNo}</button></>}</td>
                    <td className="num">
                      {o.status === 'Open' && (
                        <button className="btn pri sm" onClick={() => navigate('vch', { vchType: o.kind === 'PO' ? 'Purchase' : 'Sales', convertOrder: o })}>
                          Convert to {o.kind === 'PO' ? 'Bill' : 'Invoice'}
                        </button>
                      )}{' '}
                      <button className="btn sm bad" onClick={() => void updateCompany((d) => { d.orders = d.orders.filter((x) => x.no !== o.no); toast(`${o.no} deleted`); return d; })}>Del</button>
                    </td>
                  </tr>
                );
              }) : <tr><td colSpan={8} className="muted">No orders or quotes yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function OrderFormView() {
  const { data, params, navigate, updateCompany, toast } = useApp();
  const [kind, setKind] = useState<OrderType>(params.orderKind || 'PO');
  const pf = kind === 'PO' ? 'PO' : kind === 'Quotation' ? 'QT' : 'DNL';
  const no = nextVchNo(data, pf);
  const [date, setDate] = useState(todayISO());
  const [expDate, setExpDate] = useState(addDays(todayISO(), 15));
  const [party, setParty] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState([{ name: '', hsn: '', qty: 1, uom: 'Nos', rate: 0, disc: 0, gst: 18 }]);

  const partyOpts = data.acc
    .filter((a) => a.group === (kind === 'PO' ? 'Sundry Creditors' : 'Sundry Debtors'))
    .map((a) => ({ value: a.code, label: a.name }));
  const itemOpts = data.items.map((it) => ({ value: it.name, label: it.name, hint: `${it.hsn} · ${inr(it.rate)}` }));

  const save = async () => {
    if (!party) { toast('Select a party'); return; }
    const valid = rows.filter((r) => r.name.trim() && r.qty > 0);
    if (!valid.length) { toast('Add at least one item'); return; }
    await updateCompany((d) => {
      d.orders.unshift({ no, kind, date, expDate, party, status: 'Open', items: valid, notes });
      return logAndUpdate(d, 'CREATE', no, `${kind} created`);
    });
    toast(`${no} saved`);
    navigate('orders');
  };

  return (
    <div>
      <h1>New {kind} ({no})</h1>
      <p className="sub">Convert directly into a GST {kind === 'PO' ? 'Purchase Bill' : 'Sales Invoice'} once approved.</p>
      <div className="card flush">
        <div className="row">
          <div className="fld"><label>Document Kind</label><select className="in" value={kind} onChange={(e) => { setKind(e.target.value as OrderType); setParty(''); }}><option>PO</option><option>Quotation</option><option>Delivery Note</option></select></div>
          <div className="fld"><label>No.</label><input className="in mono" readOnly value={no} /></div>
          <div className="fld"><label>Date</label><input type="date" className="in" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="fld"><label>Valid / Expected</label><input type="date" className="in" value={expDate} onChange={(e) => setExpDate(e.target.value)} /></div>
          <div className="fld" style={{ flex: 2 }}><label>{kind === 'PO' ? 'Vendor' : 'Customer'}</label><SearchSelect options={partyOpts} value={party} onChange={setParty} placeholder="Search party…" /></div>
        </div>
        <div className="wrap" style={{ padding: '0 12px' }}>
          <table className="tbl lines">
            <thead><tr><th style={{ width: '32%' }}>Item</th><th>HSN</th><th className="num">Qty</th><th>UOM</th><th className="num">Rate</th><th className="num">Disc%</th><th className="num">GST%</th><th /></tr></thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td><SearchSelect options={itemOpts} value={r.name} onChange={(nm) => {
                    const it = data.items.find((x) => x.name === nm);
                    setRows((p) => p.map((row, i) => i === idx ? { ...row, name: nm, hsn: it?.hsn || '', uom: it?.uom || 'Nos', rate: it ? (kind === 'PO' ? it.purchaseRate || it.rate : it.rate) : 0, gst: it?.gst ?? 18 } : row));
                  }} /></td>
                  <td><input className="in mono" value={r.hsn} onChange={(e) => setRows((p) => p.map((x, i) => i === idx ? { ...x, hsn: e.target.value } : x))} /></td>
                  <td><input type="number" className="in num" value={r.qty} onChange={(e) => setRows((p) => p.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) || 0 } : x))} /></td>
                  <td><input className="in" value={r.uom} onChange={(e) => setRows((p) => p.map((x, i) => i === idx ? { ...x, uom: e.target.value } : x))} /></td>
                  <td><input type="number" className="in num" value={r.rate} onChange={(e) => setRows((p) => p.map((x, i) => i === idx ? { ...x, rate: Number(e.target.value) || 0 } : x))} /></td>
                  <td><input type="number" className="in num" value={r.disc} onChange={(e) => setRows((p) => p.map((x, i) => i === idx ? { ...x, disc: Number(e.target.value) || 0 } : x))} /></td>
                  <td><input type="number" className="in num" value={r.gst} onChange={(e) => setRows((p) => p.map((x, i) => i === idx ? { ...x, gst: Number(e.target.value) || 0 } : x))} /></td>
                  <td><button className="btn sm" onClick={() => rows.length > 1 && setRows((p) => p.filter((_, i) => i !== idx))}><Trash2 size={12} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '8px 14px' }}><button className="btn sm" onClick={() => setRows((p) => [...p, { name: '', hsn: '', qty: 1, uom: 'Nos', rate: 0, disc: 0, gst: 18 }])}><Plus size={13} /> Add row</button></div>
        <div className="row" style={{ paddingTop: 0 }}><div className="fld"><label>Notes / Terms</label><input className="in" value={notes} onChange={(e) => setNotes(e.target.value)} /></div></div>
        <div className="mf"><button className="btn" onClick={() => navigate('orders')}>Cancel</button><button className="btn pri" onClick={() => void save()}>Save {kind}</button></div>
      </div>
    </div>
  );
}
