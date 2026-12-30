import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useApp } from '../store';
import { GROUP_LIST } from '../core/constants';
import {
  accBal, accBy, accName, balanceSheet, computeRatios, profitAndLoss, trialBalance,
} from '../core/engine';
import { exportCsv } from '../core/exports';
import { addDays, drCr, fmtDate, inRange, inr, r2 } from '../core/utils';

export function CoaView() {
  const { data, period, navigate } = useApp();
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('');

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.acc.filter((a) => (!grp || a.group === grp) && (!query || `${a.code} ${a.name} ${a.group}`.toLowerCase().includes(query)));
  }, [data.acc, q, grp]);

  return (
    <div>
      <div className="flex mb">
        <div><h1>Chart of Accounts</h1><p className="sub" style={{ margin: 0 }}>Live ledger balances including opening balances and posted vouchers.</p></div>
        <div className="sp" />
        <button className="btn pri" onClick={() => navigate('settings', { settingsTab: 'led' })}>+ New Ledger</button>
      </div>
      <div className="card flush">
        <div className="ph">
          <input className="in" style={{ maxWidth: 260 }} placeholder="Search code, name, group…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="in" style={{ maxWidth: 190 }} value={grp} onChange={(e) => setGrp(e.target.value)}>
            <option value="">All groups</option>
            {GROUP_LIST.map((g) => <option key={g}>{g}</option>)}
          </select>
        </div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Code</th><th>Account</th><th>Group</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
            <tbody>
              {rows.map((a) => {
                const b = accBal(data, a.code, period.to);
                return (
                  <tr key={a.code}>
                    <td className="mono">{a.code}</td>
                    <td><button className="lk" onClick={() => navigate('ledger', { ledgerCode: a.code })}>{a.name}</button></td>
                    <td>{a.group}</td>
                    <td className="num">{b > 0 ? inr(b) : ''}</td>
                    <td className="num">{b < 0 ? inr(-b) : ''}</td>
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

export function LedgerView() {
  const { data, params, period, navigate, goBack } = useApp();
  const code = params.ledgerCode || '1002';
  const acc = accBy(data, code);
  const [from, setFrom] = useState(period.from);
  const [to, setTo] = useState(period.to);

  if (!acc) return <div className="card">Ledger not found. <button className="lk" onClick={() => navigate('coa')}>Back to Chart of Accounts</button></div>;

  const opening = from ? accBal(data, code, addDays(from, -1)) : acc.open;
  let running = opening;
  let td = 0;
  let tc = 0;
  const rows = [...data.vch]
    .filter((v) => inRange(v.date, from, to))
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((v) => v.lines.filter((l) => l[0] === code).map((l) => {
      running = r2(running + l[1] - l[2]);
      td += l[1];
      tc += l[2];
      const opp = v.lines.filter((x) => x[0] !== code).map((x) => x[0]);
      return { v, dr: l[1], cr: l[2], bal: running, opp };
    }));

  return (
    <div>
      <div className="flex mb">
        <button className="btn sm" onClick={goBack}>← Back</button>
        <h1 style={{ margin: 0 }}>{acc.name}</h1>
        <span className="muted">{acc.code} · {acc.group}</span>
        <div className="sp" />
        <select className="in" style={{ maxWidth: 230 }} value={code} onChange={(e) => navigate('ledger', { ledgerCode: e.target.value })}>
          {data.acc.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
        </select>
      </div>
      <div className="cards">
        <div className="card"><div className="k">Opening</div><div className="v" style={{ fontSize: 18 }}>{drCr(opening)}</div></div>
        <div className="card"><div className="k">Total Debit</div><div className="v" style={{ fontSize: 18 }}>{inr(td)}</div></div>
        <div className="card"><div className="k">Total Credit</div><div className="v" style={{ fontSize: 18 }}>{inr(tc)}</div></div>
        <div className="card"><div className="k">Closing</div><div className="v" style={{ fontSize: 18 }}>{drCr(running)}</div></div>
      </div>
      <div className="card flush">
        <div className="ph">
          <label className="flex">From <input type="date" className="in" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="flex">To <input type="date" className="in" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <span className="sp" />
          <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
        </div>
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>Vch No.</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead>
            <tbody>
              <tr className="grp-row"><td /><td><i>Opening Balance</i></td><td /><td /><td /><td /><td className="num">{drCr(opening)}</td></tr>
              {rows.length ? rows.map((r, i) => (
                <tr key={`${r.v.no}-${i}`}>
                  <td>{fmtDate(r.v.date)}</td>
                  <td>{r.dr ? 'To ' : 'By '}{r.opp.slice(0, 2).map((c) => <button key={c} className="lk" style={{ marginRight: 4 }} onClick={() => navigate('ledger', { ledgerCode: c })}>{accName(data, c)}</button>)}{r.opp.length > 2 ? `+${r.opp.length - 2}` : ''}</td>
                  <td>{r.v.type}</td>
                  <td><button className="lk mono" onClick={() => navigate('vch', { editNo: r.v.no })}>{r.v.no}</button></td>
                  <td className="num">{r.dr ? inr(r.dr) : ''}</td>
                  <td className="num">{r.cr ? inr(r.cr) : ''}</td>
                  <td className="num">{drCr(r.bal)}</td>
                </tr>
              )) : <tr><td colSpan={7} className="muted">No vouchers in this period.</td></tr>}
            </tbody>
            <tfoot><tr><td colSpan={4}>Closing Total</td><td className="num">{inr(td)}</td><td className="num">{inr(tc)}</td><td className="num">{drCr(running)}</td></tr></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

export function TrialBalanceView() {
  const { data, period, navigate, toast } = useApp();
  const tb = useMemo(() => trialBalance(data, period.from, period.to), [data, period]);
  const ok = Math.abs(tb.diff) < 0.01;

  return (
    <div>
      <div className="flex mb">
        <div>
          <h1>Trial Balance</h1>
          <p className="sub" style={{ margin: 0 }}>
            As on {fmtDate(period.to) || 'All Dates'} · FY {data.co.fy} · <span className={`badge ${ok ? 'ok' : 'bad'}`}>{ok ? 'Balanced' : `Diff ${inr(Math.abs(tb.diff))}`}</span>
          </p>
        </div>
        <div className="sp" />
        <button className="btn sm" onClick={() => {
          exportCsv('trial-balance.csv', ['Code', 'Account', 'Group', 'Opening', 'Period Dr', 'Period Cr', 'Closing Dr', 'Closing Cr'],
            tb.rows.map((r) => [r.acc.code, r.acc.name, r.acc.group, r.open, r.dr, r.cr, r.close > 0 ? r.close : 0, r.close < 0 ? -r.close : 0]));
          toast('Trial Balance CSV exported');
        }}><Download size={13} /> CSV</button>
        <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
      </div>
      {Math.abs(tb.openDiff) > 0.01 && <div className="note bad">Opening balances differ by <b>{inr(Math.abs(tb.openDiff))}</b>. Check Settings → Ledgers.</div>}
      <div className="card flush">
        <div className="wrap">
          <table className="tbl">
            <thead><tr><th>Code</th><th>Account</th><th>Group</th><th className="num">Opening</th><th className="num">Period Dr</th><th className="num">Period Cr</th><th className="num">Closing Dr</th><th className="num">Closing Cr</th></tr></thead>
            <tbody>
              {tb.rows.map((r) => (
                <tr key={r.acc.code}>
                  <td className="mono">{r.acc.code}</td>
                  <td><button className="lk" onClick={() => navigate('ledger', { ledgerCode: r.acc.code })}>{r.acc.name}</button></td>
                  <td>{r.acc.group}</td>
                  <td className="num muted">{drCr(r.open, '—')}</td>
                  <td className="num">{r.dr ? inr(r.dr) : ''}</td>
                  <td className="num">{r.cr ? inr(r.cr) : ''}</td>
                  <td className="num">{r.close > 0 ? inr(r.close) : ''}</td>
                  <td className="num">{r.close < 0 ? inr(-r.close) : ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={6}>Closing Total</td><td className="num">{inr(tb.totDr)}</td><td className="num">{inr(tb.totCr)}</td></tr></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ProfitLossView() {
  const { data, period, navigate } = useApp();
  const p = useMemo(() => profitAndLoss(data, period.from, period.to), [data, period]);
  const gm = p.totSales > 0 ? ((p.grossProfit / p.totSales) * 100).toFixed(1) + '%' : '—';
  const nm = p.totSales > 0 ? ((p.netProfit / p.totSales) * 100).toFixed(1) + '%' : '—';
  const tradeTot = Math.max(p.totSales, p.totPurch);
  const plBal = Math.max(r2(Math.max(p.grossProfit, 0) + p.totIndInc), r2(Math.max(-p.grossProfit, 0) + p.totIndExp));

  const row = (r: { acc: { code: string; name: string }; val: number }) => (
    <tr key={r.acc.code}>
      <td><button className="lk" onClick={() => navigate('ledger', { ledgerCode: r.acc.code })}>{r.acc.name}</button></td>
      <td className="num">{inr(r.val)}</td>
    </tr>
  );

  return (
    <div>
      <div className="flex mb">
        <div><h1>Profit &amp; Loss Account</h1><p className="sub" style={{ margin: 0 }}>{data.co.name} · {period.mode === 'ALL' ? 'All Dates' : `${fmtDate(period.from)} → ${fmtDate(period.to)}`}</p></div>
        <div className="sp" />
        <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
      </div>
      <div className="cards">
        <div className="card"><div className="k">Total Revenue</div><div className="v">{inr(p.totSales)}</div></div>
        <div className="card"><div className="k">Gross Profit</div><div className={`v ${p.grossProfit >= 0 ? 'ok-txt' : 'bad-txt'}`}>{inr(p.grossProfit)}</div><small className="muted">Margin: {gm}</small></div>
        <div className="card"><div className="k">Indirect Expenses</div><div className="v">{inr(p.totIndExp)}</div></div>
        <div className="card"><div className="k">Net {p.netProfit >= 0 ? 'Profit' : 'Loss'}</div><div className={`v ${p.netProfit >= 0 ? 'ok-txt' : 'bad-txt'}`}>{inr(Math.abs(p.netProfit))}</div><small className="muted">Margin: {nm}</small></div>
      </div>

      <h3>Trading Account</h3>
      <div className="grid-eq mt">
        <div className="card flush"><div className="ph"><h2>Direct Costs &amp; Purchases (Dr)</h2></div>
          <table className="tbl"><tbody>{p.purch.map(row)}{p.grossProfit >= 0 && <tr className="tot-row"><td>Gross Profit c/o</td><td className="num ok-txt">{inr(p.grossProfit)}</td></tr>}</tbody><tfoot><tr><td>Total</td><td className="num">{inr(tradeTot)}</td></tr></tfoot></table>
        </div>
        <div className="card flush"><div className="ph"><h2>Sales &amp; Direct Income (Cr)</h2></div>
          <table className="tbl"><tbody>{p.sales.map(row)}{p.grossProfit < 0 && <tr className="tot-row"><td>Gross Loss c/o</td><td className="num bad-txt">{inr(-p.grossProfit)}</td></tr>}</tbody><tfoot><tr><td>Total</td><td className="num">{inr(tradeTot)}</td></tr></tfoot></table>
        </div>
      </div>

      <h3>Profit &amp; Loss Account</h3>
      <div className="grid-eq mt">
        <div className="card flush"><div className="ph"><h2>Indirect Expenses (Dr)</h2></div>
          <table className="tbl"><tbody>{p.grossProfit < 0 && <tr className="grp-row"><td>Gross Loss b/f</td><td className="num bad-txt">{inr(-p.grossProfit)}</td></tr>}{p.indExp.map(row)}{p.netProfit >= 0 && <tr className="tot-row"><td>Net Profit</td><td className="num ok-txt">{inr(p.netProfit)}</td></tr>}</tbody><tfoot><tr><td>Total</td><td className="num">{inr(plBal)}</td></tr></tfoot></table>
        </div>
        <div className="card flush"><div className="ph"><h2>Indirect Income (Cr)</h2></div>
          <table className="tbl"><tbody>{p.grossProfit >= 0 && <tr className="grp-row"><td>Gross Profit b/f</td><td className="num ok-txt">{inr(p.grossProfit)}</td></tr>}{p.indInc.map(row)}{p.netProfit < 0 && <tr className="tot-row"><td>Net Loss</td><td className="num bad-txt">{inr(-p.netProfit)}</td></tr>}</tbody><tfoot><tr><td>Total</td><td className="num">{inr(plBal)}</td></tr></tfoot></table>
        </div>
      </div>
    </div>
  );
}

export function BalanceSheetView() {
  const { data, period, navigate } = useApp();
  const bs = useMemo(() => balanceSheet(data, period.to), [data, period.to]);
  const ok = Math.abs(bs.diff) < 0.01;

  const renderList = (list: typeof bs.assets) => list.map((g) => (
    <tbody key={g.group}>
      <tr className="grp-row"><td>{g.group}</td><td className="num">{inr(g.total)}</td></tr>
      {g.items.map((r) => (
        <tr key={r.acc.code}>
          <td className="indent"><button className="lk" onClick={() => navigate('ledger', { ledgerCode: r.acc.code })}>{r.acc.name}</button></td>
          <td className="num">{inr(r.val)}</td>
        </tr>
      ))}
    </tbody>
  ));

  return (
    <div>
      <div className="flex mb">
        <div>
          <h1>Balance Sheet</h1>
          <p className="sub" style={{ margin: 0 }}>As on {fmtDate(period.to) || 'Latest'} · FY {data.co.fy} · <span className={`badge ${ok ? 'ok' : 'bad'}`}>{ok ? 'Assets = Liabilities + Equity' : `Diff ${inr(Math.abs(bs.diff))}`}</span></p>
        </div>
        <div className="sp" />
        <button className="btn sm" onClick={() => window.print()}><Printer size={13} /> Print</button>
      </div>
      <div className="grid-eq">
        <div className="card flush"><div className="ph"><h2>Liabilities &amp; Equity</h2></div>
          <table className="tbl">
            {renderList(bs.liabs)}
            <tbody><tr className="grp-row"><td>Profit &amp; Loss A/c (Current FY)</td><td className={`num ${bs.np >= 0 ? 'ok-txt' : 'bad-txt'}`}>{inr(bs.np)}</td></tr></tbody>
            <tfoot><tr><td>Total Liabilities &amp; Equity</td><td className="num">{inr(bs.totLiab)}</td></tr></tfoot>
          </table>
        </div>
        <div className="card flush"><div className="ph"><h2>Assets</h2></div>
          <table className="tbl">
            {renderList(bs.assets)}
            <tfoot><tr><td>Total Assets</td><td className="num">{inr(bs.totAsset)}</td></tr></tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

export function RatiosCashFlowView() {
  const { data, period } = useApp();
  const r = useMemo(() => computeRatios(data, period.from, period.to), [data, period]);
  const cf = r.cashFlow;

  return (
    <div>
      <h1>Ratio Analysis &amp; Cash Flow</h1>
      <p className="sub">Key liquidity, profitability, solvency, and working-capital metrics computed live from your books.</p>
      <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="card"><div className="k">Current Ratio</div><div className="v">{r.currentRatio !== null ? `${r.currentRatio} : 1` : '—'}</div><small className="muted">CA {inr(r.curAssets)} / CL {inr(r.curLiab)}</small></div>
        <div className="card"><div className="k">Quick Ratio</div><div className="v">{r.quickRatio !== null ? `${r.quickRatio} : 1` : '—'}</div><small className="muted">Excludes inventory</small></div>
        <div className="card"><div className="k">Working Capital</div><div className={`v ${r.workingCapital >= 0 ? 'ok-txt' : 'bad-txt'}`}>{inr(r.workingCapital)}</div><small className="muted">CA − CL</small></div>
        <div className="card"><div className="k">Gross / Net Margin</div><div className="v">{r.grossMargin}% / {r.netMargin}%</div><small className="muted">Operating efficiency</small></div>
        <div className="card"><div className="k">Debt / Equity</div><div className="v">{r.debtToEquity !== null ? `${r.debtToEquity} : 1` : '—'}</div><small className="muted">Loans {inr(r.loans)}</small></div>
        <div className="card"><div className="k">DSO / DPO (Days)</div><div className="v">{r.receivableDays}d / {r.payableDays}d</div><small className="muted">Receivable vs Payable cycle</small></div>
      </div>

      <div className="card flush">
        <div className="ph"><h2>Cash Flow Summary (Direct Method)</h2></div>
        <table className="tbl">
          <tbody>
            <tr><td>Cash Flow from Operating Activities</td><td className={`num ${cf.operating >= 0 ? 'ok-txt' : 'bad-txt'}`}><b>{inr(cf.operating)}</b></td></tr>
            <tr><td>Cash Flow from Investing Activities (Fixed Assets)</td><td className={`num ${cf.investing >= 0 ? 'ok-txt' : 'bad-txt'}`}><b>{inr(cf.investing)}</b></td></tr>
            <tr><td>Cash Flow from Financing Activities (Capital / Loans)</td><td className={`num ${cf.financing >= 0 ? 'ok-txt' : 'bad-txt'}`}><b>{inr(cf.financing)}</b></td></tr>
          </tbody>
          <tfoot>
            <tr><td>Total Inflow {inr(cf.inflow)} · Total Outflow {inr(cf.outflow)} → Net Change</td><td className={`num ${cf.net >= 0 ? 'ok-txt' : 'bad-txt'}`}>{inr(cf.net)}</td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
