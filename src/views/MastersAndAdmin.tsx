import { useEffect, useState } from 'react';
import { Building2, Download, FileCode2, FileUp, Monitor, Moon, RefreshCw, Sun } from 'lucide-react';
import { useApp } from '../store';
import type { AccountGroup, Employee } from '../core/types';
import { DR_GROUPS, GROUP_LIST, STATES, SYSTEM_CODES } from '../core/constants';
import { accBal, accBy, nextAccCode, rolloverFinancialYear } from '../core/engine';
import { buildTallyXml } from '../core/exports';
import { importTallyXml } from '../core/importers';
import { createBlankCompany, createSampleCompany } from '../core/templates';
import { validateCompanyBackup } from '../db/database';
import { downloadFile, drCr, fyBounds, isValidGSTIN, r2, todayISO, uid } from '../core/utils';

export function PartiesView({ group, title }: { group: 'Sundry Debtors' | 'Sundry Creditors'; title: string }) {
  const { data, updateCompany, navigate, toast } = useApp();
  const list = data.acc.filter((a) => a.group === group);
  const [editCode, setEditCode] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [state, setState] = useState(data.co.state || '27');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [creditDays, setCreditDays] = useState(30);
  const [open, setOpen] = useState('');

  const reset = () => { setEditCode(null); setName(''); setGstin(''); setState(data.co.state || '27'); setPhone(''); setAddress(''); setCreditDays(30); setOpen(''); };

  const isEditUsed = Boolean(editCode && data.vch.some((v) => v.lines.some((l) => l[0] === editCode)));

  const save = async () => {
    if (!name.trim()) { toast('Enter a name'); return; }
    if (gstin && !isValidGSTIN(gstin)) toast('Note: GSTIN format looks unusual');
    const signedOpen = r2((Number(open) || 0) * (DR_GROUPS.includes(group) ? 1 : -1));
    await updateCompany((d) => {
      const cap = accBy(d, '3001')!;
      if (editCode) {
        const a = accBy(d, editCode);
        if (a) {
          const used = d.vch.some((v) => v.lines.some((l) => l[0] === editCode));
          if (!used) {
            cap.open = r2(cap.open - (signedOpen - a.open));
            a.open = signedOpen;
          }
          a.name = name.trim();
          a.meta = { gstin: gstin.toUpperCase(), state, phone, address, creditDays };
        }
      } else {
        cap.open = r2(cap.open - signedOpen);
        d.acc.push({ code: nextAccCode(d, group), name: name.trim(), group, open: signedOpen, meta: { gstin: gstin.toUpperCase(), state, phone, address, creditDays } });
      }
      return d;
    });
    toast(editCode ? 'Updated' : 'Added');
    reset();
  };

  return (
    <div>
      <h1>{title}</h1>
      <p className="sub">GSTIN prefix auto-sets State &amp; Place of Supply. Once vouchers exist, adjust balances via Journal Voucher (F7).</p>
      <div className="card flush mb">
        <div className="row">
          <div className="fld" style={{ flex: 2 }}><label>Name</label><input className="in" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="fld"><label>GSTIN</label><input className="in mono" maxLength={15} value={gstin} onChange={(e) => { const v = e.target.value.toUpperCase(); setGstin(v); if (STATES[v.slice(0, 2)]) setState(v.slice(0, 2)); }} /></div>
          <div className="fld"><label>State</label><select className="in" value={state} onChange={(e) => setState(e.target.value)}>{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{k} - {v}</option>)}</select></div>
          <div className="fld"><label>Phone</label><input className="in" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="fld" style={{ maxWidth: 95 }}><label>Credit d</label><input type="number" className="in num" value={creditDays} onChange={(e) => setCreditDays(Number(e.target.value) || 0)} /></div>
          <div className="fld">
            <label>Opening ({DR_GROUPS.includes(group) ? 'Dr' : 'Cr'})</label>
            <input type="number" step="0.01" className="in num" value={open} disabled={isEditUsed} title={isEditUsed ? 'Locked because vouchers exist — adjust via Journal Voucher (F7)' : undefined} onChange={(e) => setOpen(e.target.value)} />
          </div>
          <div className="fld" style={{ flex: 2 }}><label>Address</label><input className="in" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="fld" style={{ flex: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            <button className="btn pri" onClick={() => void save()}>{editCode ? 'Update' : 'Add'}</button>
            {editCode && <button className="btn" onClick={reset}>Cancel</button>}
          </div>
        </div>
        {isEditUsed && (
          <div className="note warn" style={{ margin: '0 16px 14px' }}>
            <span>Opening balance is locked because vouchers exist for this party. Change balances via a voucher.</span>
            <button className="btn sm" onClick={() => navigate('vch', { vchType: 'Journal', prefillParty: editCode! })}>Pass Journal (F7) →</button>
          </div>
        )}
      </div>
      <div className="card flush">
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>GSTIN</th><th>State</th><th>Phone</th><th className="num">Credit</th><th className="num">Balance</th><th></th></tr></thead>
            <tbody>
              {list.map((a) => {
                const used = data.vch.some((v) => v.lines.some((l) => l[0] === a.code));
                return (
                  <tr key={a.code}>
                    <td><button className="lk" onClick={() => navigate('ledger', { ledgerCode: a.code })}>{a.name}</button></td>
                    <td className="mono">{a.meta?.gstin || '—'}</td><td>{STATES[a.meta?.state || ''] || '—'}</td>
                    <td>{a.meta?.phone || ''}</td><td className="num">{a.meta?.creditDays ?? 30}d</td>
                    <td className="num"><b>{drCr(accBal(data, a.code))}</b></td>
                    <td className="num">
                      <button className="btn sm" onClick={() => { setEditCode(a.code); setName(a.name); setGstin(a.meta?.gstin || ''); setState(a.meta?.state || '27'); setPhone(a.meta?.phone || ''); setAddress(a.meta?.address || ''); setCreditDays(a.meta?.creditDays ?? 30); setOpen(a.open ? String(Math.abs(a.open)) : ''); }}>Edit</button>{' '}
                      {!used && <button className="btn sm bad" onClick={() => void updateCompany((d) => { const i = d.acc.findIndex((x) => x.code === a.code); if (i >= 0) { accBy(d, '3001')!.open = r2(accBy(d, '3001')!.open + d.acc[i].open); d.acc.splice(i, 1); } return d; })}>Del</button>}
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

export function CompaniesView() {
  const { companies, data, switchCompany, addCompany, removeCompany, toast } = useApp();
  const [name, setName] = useState('');
  const [fy, setFy] = useState(fyBounds('').label);
  const [state, setState] = useState('27');
  const [gstin, setGstin] = useState('');

  const createNew = async (sample: boolean) => {
    if (!sample && !name.trim()) { toast('Enter a company name'); return; }
    const co = sample ? { ...createSampleCompany(), id: uid('co') } : createBlankCompany(name.trim(), fy, gstin, state);
    await addCompany(co);
    toast(`Created ${co.co.name}`);
  };

  const doRollover = async () => {
    const next = rolloverFinancialYear(data);
    await addCompany(next);
    toast(`Rolled over into new company books for FY ${next.co.fy}`);
  };

  return (
    <div>
      <h1>Companies &amp; Financial Year Rollover</h1>
      <p className="sub">Manage unlimited companies offline in IndexedDB. Roll over closing balances cleanly into next FY.</p>

      <div className="card flush mb">
        <div className="ph"><h2>Your Companies ({companies.length})</h2><span className="sp" />
          <button className="btn teal sm" onClick={() => void doRollover()}><RefreshCw size={13} /> Rollover Active FY → Next Year</button>
        </div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Company</th><th>FY</th><th>GSTIN</th><th className="num">Ledgers</th><th className="num">Vouchers</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.co.name}</b></td>
                  <td className="mono">{c.co.fy}</td>
                  <td className="mono">{c.co.gstin || '—'}</td>
                  <td className="num">{c.acc.length}</td>
                  <td className="num">{c.vch.length}</td>
                  <td>{c.id === data.id ? <span className="badge ok">Active</span> : <span className="badge info">Stored</span>}</td>
                  <td className="num">
                    {c.id !== data.id && <button className="btn pri sm" onClick={() => void switchCompany(c.id)}>Open</button>}{' '}
                    {companies.length > 1 && <button className="btn sm bad" onClick={() => void removeCompany(c.id)}>Delete</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2 className="mb"><Building2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Create New Company</h2>
        <div className="row" style={{ padding: 0 }}>
          <div className="fld" style={{ flex: 2 }}><label>Business Name</label><input className="in" placeholder="e.g. Bharat Components Pvt Ltd" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="fld"><label>Financial Year</label><input className="in mono" value={fy} onChange={(e) => setFy(e.target.value)} /></div>
          <div className="fld"><label>State</label><select className="in" value={state} onChange={(e) => setState(e.target.value)}>{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{k} - {v}</option>)}</select></div>
          <div className="fld"><label>GSTIN (optional)</label><input className="in mono" maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} /></div>
        </div>
        <div className="flex mt">
          <button className="btn pri" onClick={() => void createNew(false)}>Create Blank Company</button>
          <button className="btn" onClick={() => void createNew(true)}>Create Demo Company</button>
        </div>
      </div>
    </div>
  );
}

export function SettingsView() {
  const { data, params, theme, dense, setThemeMode, setDenseMode, updateCompany, addCompany, toast } = useApp();
  const [tab, setTab] = useState(params.settingsTab || 'co');
  useEffect(() => { if (params.settingsTab) setTab(params.settingsTab); }, [params.settingsTab]);
  const [co, setCo] = useState(data.co);
  const [ledName, setLedName] = useState('');
  const [ledGrp, setLedGrp] = useState<AccountGroup>('Indirect Expenses');
  const [ledOpen, setLedOpen] = useState('');
  const [newGodown, setNewGodown] = useState('');
  const [empForm, setEmpForm] = useState<Omit<Employee, 'id'>>({ name: '', dept: '', designation: '', basic: 0, da: 0, hra: 0, other: 0, bank: '', ifsc: '' });

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!validateCompanyBackup(parsed)) throw new Error('Invalid');
      const imported = { ...parsed, id: uid('co'), audit: [{ id: uid('aud'), ts: new Date().toISOString(), action: 'RESTORE' as const, ref: file.name, detail: 'Imported from JSON backup' }, ...(parsed.audit || [])] };
      await addCompany(imported);
      toast(`Imported ${imported.co.name}`);
    } catch { toast('Invalid JSON backup file'); }
  };

  return (
    <div>
      <h1>Settings &amp; Data Export</h1>
      <p className="sub">{data.co.name} · FY {data.co.fy}</p>
      <div className="tabs">
        {[['co', 'Company Profile'], ['appearance', 'Appearance'], ['led', 'Ledgers'], ['godowns', 'Godowns'], ['emp', 'Employees'], ['data', 'Backup & Data']].map(([k, l]) => (
          <button key={k} className={`btn sm ${tab === k ? 'pri' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'appearance' && (
        <div className="card">
          <h2 style={{ marginBottom: 4 }}>Appearance &amp; Display</h2>
          <p className="sub">Preferences save automatically in IndexedDB and apply across all companies.</p>

          <div style={{ marginBottom: 18 }}>
            <h3 style={{ marginBottom: 8 }}>Color Theme</h3>
            <div className="flex">
              <button
                className={`btn ${theme === '' ? 'pri' : ''}`}
                onClick={() => { setThemeMode(''); toast('Theme set to System default'); }}
              >
                <Monitor size={15} /> System
              </button>
              <button
                className={`btn ${theme === 'light' ? 'pri' : ''}`}
                onClick={() => { setThemeMode('light'); toast('Theme set to Light'); }}
              >
                <Sun size={15} /> Light
              </button>
              <button
                className={`btn ${theme === 'dark' ? 'pri' : ''}`}
                onClick={() => { setThemeMode('dark'); toast('Theme set to Dark'); }}
              >
                <Moon size={15} /> Dark
              </button>
            </div>
            <small className="muted" style={{ display: 'block', marginTop: 6 }}>
              Follows your device preference when set to System.
            </small>
          </div>

          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
            <h3 style={{ marginBottom: 8 }}>Layout Density</h3>
            <div className="flex">
              <button
                className={`btn ${!dense ? 'pri' : ''}`}
                onClick={() => { setDenseMode(false); toast('Display mode set to Standard'); }}
              >
                Standard
              </button>
              <button
                className={`btn ${dense ? 'pri' : ''}`}
                onClick={() => { setDenseMode(true); toast('Display mode set to Compact Ledger'); }}
              >
                Compact Ledger
              </button>
            </div>
            <small className="muted" style={{ display: 'block', marginTop: 6 }}>
              Compact Ledger enables warm paper contrast, crisp dark table headers, and tight 30px rows for high-volume data entry.
            </small>
          </div>
        </div>
      )}

      {tab === 'co' && (
        <div className="card flush">
          <div className="row">
            <div className="fld" style={{ flex: 2 }}><label>Business Name</label><input className="in" value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} /></div>
            <div className="fld"><label>Financial Year</label><input className="in mono" value={co.fy} onChange={(e) => setCo({ ...co, fy: e.target.value })} /></div>
            <div className="fld"><label>State</label><select className="in" value={co.state} onChange={(e) => setCo({ ...co, state: e.target.value })}>{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{k} - {v}</option>)}</select></div>
            <div className="fld"><label>GSTIN</label><input className="in mono" maxLength={15} value={co.gstin} onChange={(e) => setCo({ ...co, gstin: e.target.value.toUpperCase() })} /></div>
            <div className="fld"><label>PAN</label><input className="in mono" maxLength={10} value={co.pan} onChange={(e) => setCo({ ...co, pan: e.target.value.toUpperCase() })} /></div>
            <div className="fld"><label>Phone</label><input className="in" value={co.phone} onChange={(e) => setCo({ ...co, phone: e.target.value })} /></div>
            <div className="fld"><label>Email</label><input className="in" value={co.email} onChange={(e) => setCo({ ...co, email: e.target.value })} /></div>
            <div className="fld" style={{ flex: 2 }}><label>Address</label><input className="in" value={co.address} onChange={(e) => setCo({ ...co, address: e.target.value })} /></div>
            <div className="fld"><label>Bank Name</label><input className="in" value={co.bankName} onChange={(e) => setCo({ ...co, bankName: e.target.value })} /></div>
            <div className="fld"><label>Bank A/c No.</label><input className="in mono" value={co.bankAcc} onChange={(e) => setCo({ ...co, bankAcc: e.target.value })} /></div>
            <div className="fld"><label>IFSC</label><input className="in mono" value={co.bankIfsc} onChange={(e) => setCo({ ...co, bankIfsc: e.target.value.toUpperCase() })} /></div>
            <div className="fld"><label>UPI ID (for Invoice QR)</label><input className="in" placeholder="business@okhdfcbank" value={co.upiId} onChange={(e) => setCo({ ...co, upiId: e.target.value })} /></div>
            <div className="fld" style={{ flex: '1 1 100%' }}><label>Invoice Terms &amp; Conditions</label><textarea className="in" value={co.terms} onChange={(e) => setCo({ ...co, terms: e.target.value })} /></div>
          </div>
          <div className="mf"><button className="btn pri" onClick={() => void updateCompany((d) => { d.co = co; toast('Company profile saved'); return d; })}>Save Profile</button></div>
        </div>
      )}

      {tab === 'led' && (
        <div className="card flush">
          <div className="row">
            <div className="fld" style={{ flex: 2 }}><label>Ledger Name</label><input className="in" value={ledName} onChange={(e) => setLedName(e.target.value)} /></div>
            <div className="fld"><label>Group</label><select className="in" value={ledGrp} onChange={(e) => setLedGrp(e.target.value as AccountGroup)}>{GROUP_LIST.map((g) => <option key={g}>{g}</option>)}</select></div>
            <div className="fld"><label>Opening Bal</label><input type="number" step="0.01" className="in num" value={ledOpen} onChange={(e) => setLedOpen(e.target.value)} /></div>
            <div className="fld" style={{ flex: 0, justifyContent: 'flex-end' }}><button className="btn pri" onClick={() => {
              if (!ledName.trim()) { toast('Enter ledger name'); return; }
              const signed = r2((Number(ledOpen) || 0) * (DR_GROUPS.includes(ledGrp) ? 1 : -1));
              void updateCompany((d) => {
                accBy(d, '3001')!.open = r2(accBy(d, '3001')!.open - signed);
                d.acc.push({ code: nextAccCode(d, ledGrp), name: ledName.trim(), group: ledGrp, open: signed });
                return d;
              });
              setLedName(''); setLedOpen(''); toast('Ledger added');
            }}>Add Ledger</button></div>
          </div>
          <div className="wrap"><table className="tbl"><thead><tr><th>Code</th><th>Name</th><th>Group</th><th className="num">Opening</th><th className="num">Balance</th><th /></tr></thead><tbody>
            {data.acc.map((a) => (
              <tr key={a.code}>
                <td className="mono">{a.code}</td><td>{a.name}</td><td>{a.group}</td>
                <td className="num muted">{drCr(a.open, '—')}</td><td className="num">{drCr(accBal(data, a.code))}</td>
                <td className="num">{!SYSTEM_CODES.has(a.code) && !data.vch.some((v) => v.lines.some((l) => l[0] === a.code)) && (
                  <button className="btn sm bad" onClick={() => void updateCompany((d) => { const i = d.acc.findIndex((x) => x.code === a.code); if (i >= 0) { accBy(d, '3001')!.open = r2(accBy(d, '3001')!.open + d.acc[i].open); d.acc.splice(i, 1); } return d; })}>Del</button>
                )}</td>
              </tr>
            ))}
          </tbody></table></div>
        </div>
      )}

      {tab === 'godowns' && (
        <div className="card">
          <div className="flex mb">
            <input className="in" style={{ maxWidth: 260 }} placeholder="New godown / warehouse name" value={newGodown} onChange={(e) => setNewGodown(e.target.value)} />
            <button className="btn pri" onClick={() => {
              if (!newGodown.trim() || data.godowns.includes(newGodown.trim())) return;
              void updateCompany((d) => { d.godowns.push(newGodown.trim()); return d; });
              setNewGodown(''); toast('Godown added');
            }}>Add Godown</button>
          </div>
          <div className="flex">{data.godowns.map((g) => <span key={g} className="badge info" style={{ fontSize: 13, padding: '5px 12px' }}>{g}</span>)}</div>
        </div>
      )}

      {tab === 'emp' && (
        <div className="card flush">
          <div className="row">
            <div className="fld" style={{ flex: 2 }}><label>Name</label><input className="in" value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} /></div>
            <div className="fld"><label>Dept</label><input className="in" value={empForm.dept} onChange={(e) => setEmpForm({ ...empForm, dept: e.target.value })} /></div>
            <div className="fld"><label>Basic</label><input type="number" className="in num" value={empForm.basic} onChange={(e) => setEmpForm({ ...empForm, basic: Number(e.target.value) || 0 })} /></div>
            <div className="fld"><label>DA</label><input type="number" className="in num" value={empForm.da} onChange={(e) => setEmpForm({ ...empForm, da: Number(e.target.value) || 0 })} /></div>
            <div className="fld"><label>HRA</label><input type="number" className="in num" value={empForm.hra} onChange={(e) => setEmpForm({ ...empForm, hra: Number(e.target.value) || 0 })} /></div>
            <div className="fld"><label>Other</label><input type="number" className="in num" value={empForm.other} onChange={(e) => setEmpForm({ ...empForm, other: Number(e.target.value) || 0 })} /></div>
            <div className="fld"><label>Bank A/c</label><input className="in mono" value={empForm.bank} onChange={(e) => setEmpForm({ ...empForm, bank: e.target.value })} /></div>
            <div className="fld"><label>IFSC</label><input className="in mono" value={empForm.ifsc} onChange={(e) => setEmpForm({ ...empForm, ifsc: e.target.value.toUpperCase() })} /></div>
            <div className="fld" style={{ flex: 0, justifyContent: 'flex-end' }}><button className="btn pri" onClick={() => {
              if (!empForm.name.trim() || !empForm.basic) { toast('Enter name and basic pay'); return; }
              void updateCompany((d) => {
                const next = `E${String(d.emp.length + 1).padStart(3, '0')}`;
                d.emp.push({ ...empForm, id: next });
                return d;
              });
              setEmpForm({ name: '', dept: '', designation: '', basic: 0, da: 0, hra: 0, other: 0, bank: '', ifsc: '' }); toast('Employee added');
            }}>Add</button></div>
          </div>
          <div className="wrap"><table className="tbl"><thead><tr><th>ID</th><th>Name</th><th>Dept</th><th className="num">Basic</th><th className="num">DA</th><th className="num">HRA</th><th className="num">Other</th><th /></tr></thead><tbody>
            {data.emp.map((e) => (
              <tr key={e.id}><td className="mono">{e.id}</td><td>{e.name}</td><td>{e.dept}</td><td className="num">{e.basic}</td><td className="num">{e.da}</td><td className="num">{e.hra}</td><td className="num">{e.other}</td><td className="num"><button className="btn sm bad" onClick={() => void updateCompany((d) => { d.emp = d.emp.filter((x) => x.id !== e.id); return d; })}>Del</button></td></tr>
            ))}
          </tbody></table></div>
        </div>
      )}

      {tab === 'data' && (
        <div className="card">
          <h2>Backups &amp; Data Exchange</h2>
          <p className="sub">Active storage engine: <b>IndexedDB (<span className="mono">LedgerlineERP_v2</span>)</b> — ready for Tauri SQLite (<span className="mono">Data/</span> folder) on Windows, Linux &amp; Android.</p>
          <div className="flex">
            <button className="btn pri" onClick={() => {
              downloadFile(`ledgerline-${data.co.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${todayISO()}.json`, JSON.stringify(data, null, 2), 'application/json');
              try { localStorage.setItem('ledgerline.lastBackup', new Date().toISOString()); } catch { /* ignore */ }
              toast('JSON backup downloaded');
            }}>
              <Download size={14} /> Download JSON Backup
            </button>
            <label className="btn" style={{ cursor: 'pointer' }}>
              <FileUp size={14} /> Import JSON Backup
              <input type="file" accept=".json,application/json" hidden onChange={(e) => { void importBackup(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <button className="btn teal" onClick={() => { downloadFile(`ledgerline-xml-${data.co.fy}.xml`, buildTallyXml(data), 'application/xml'); toast('Accounting XML exported'); }}>
              <FileCode2 size={14} /> Export XML
            </button>
            <label className="btn" style={{ cursor: 'pointer' }}>
              <FileUp size={14} /> Import XML
              <input type="file" accept=".xml,text/xml,application/xml" hidden onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                try {
                  const res = importTallyXml(data, await f.text());
                  await updateCompany(() => res.data);
                  toast(`Imported ${res.ledgersAdded} ledgers & ${res.vouchersAdded} vouchers (${res.skipped} skipped)`);
                } catch { toast('Invalid XML ledger file'); }
              }} />
            </label>
          </div>
          <small className="muted" style={{ display: 'block', marginTop: 10 }}>
            XML export/import uses standard accounting ledger XML (compatible with TallyPrime XML backups).
          </small>
        </div>
      )}
    </div>
  );
}

export function AuditTrailView() {
  const { data } = useApp();
  return (
    <div>
      <h1>Audit Trail</h1>
      <p className="sub">Immutable change log of creations, edits, deletions, BRS clearing, FY rollovers, and restores.</p>
      <div className="card flush">
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Timestamp</th><th>Action</th><th>Reference</th><th>Details</th></tr></thead>
            <tbody>
              {data.audit.length ? data.audit.map((a) => (
                <tr key={a.id}>
                  <td className="mono muted">{new Date(a.ts).toLocaleString('en-IN')}</td>
                  <td><span className={`badge ${a.action}`}>{a.action}</span></td>
                  <td className="mono"><b>{a.ref}</b></td>
                  <td>{a.detail}</td>
                </tr>
              )) : <tr><td colSpan={4} className="muted">No audit events yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
