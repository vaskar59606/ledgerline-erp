import { useMemo } from 'react';
import { useApp } from '../store';
import {
  accBal, accMove, accName, balanceSheet, billStatus, gstSummary, isBankCash,
  outstandingAgeing, profitAndLoss, stockSummary, trialBalance, voucherTotal,
} from '../core/engine';
import { fmtDate, inr, inr0, r2 } from '../core/utils';

export function DashboardView() {
  const { data, period, navigate, openInvoice } = useApp();

  const stats = useMemo(() => {
    const rec = outstandingAgeing(data, 'rec');
    const pay = outstandingAgeing(data, 'pay');
    const bankCash = data.acc.filter(isBankCash).reduce((s, a) => s + accBal(data, a.code), 0);
    const cash = accBal(data, '1001');
    const pnl = profitAndLoss(data, period.from, period.to);
    const gst = gstSummary(data, period.from, period.to);
    const bs = balanceSheet(data, period.to);
    const tb = trialBalance(data, period.from, period.to);
    const lowItems = stockSummary(data).filter((s) => s.low);
    const recOverdue = r2(rec.bills.filter((b) => b.overdueDays > 0).reduce((s, b) => s + b.pending, 0));
    const recPct = rec.total > 0 ? Math.round(((rec.total - recOverdue) / rec.total) * 100) : 100;

    const bankCodes = new Set(data.acc.filter(isBankCash).map((a) => a.code));
    const now = new Date();
    const cashFlow = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      let inf = 0;
      let outf = 0;
      for (const v of data.vch) {
        if (v.date.slice(0, 7) !== ym) continue;
        for (const l of v.lines) {
          if (bankCodes.has(l[0])) { inf += l[1]; outf += l[2]; }
        }
      }
      return { lbl: d.toLocaleString('en', { month: 'short' }), inf: r2(inf), outf: r2(outf) };
    });

    const expenses = data.acc
      .filter((a) => ['Purchases', 'Direct Expenses', 'Indirect Expenses'].includes(a.group))
      .map((a) => {
        const mv = accMove(data, a.code, period.from, period.to);
        return { acc: a, val: r2(mv.dr - mv.cr) };
      })
      .filter((x) => x.val > 0)
      .sort((a, b) => b.val - a.val)
      .slice(0, 5);

    const recent = [...data.vch].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
    return { rec, pay, bankCash, cash, pnl, gst, bs, tb, lowItems, recOverdue, recPct, cashFlow, expenses, recent };
  }, [data, period]);

  const mx = Math.max(1, ...stats.cashFlow.flatMap((x) => [x.inf, x.outf]));
  const bh = (x: number) => Math.max((x / mx) * 110, x ? 3 : 0);

  return (
    <div>
      <div className="flex mb">
        <div>
          <h1>Dashboard</h1>
          <p className="sub" style={{ margin: 0 }}>
            {data.co.name} · FY {data.co.fy} · {period.mode === 'ALL' ? 'All Dates' : `${fmtDate(period.from)} → ${fmtDate(period.to)}`}
          </p>
        </div>
        <div className="sp" />
        <button className="btn" onClick={() => navigate('vch', { vchType: 'Sales' })}>+ Invoice <kbd>F8</kbd></button>
        <button className="btn" onClick={() => navigate('vch', { vchType: 'Receipt' })}>+ Receipt <kbd>F6</kbd></button>
        <button className="btn pri" onClick={() => navigate('vch', { vchType: 'Purchase' })}>+ Bill <kbd>F9</kbd></button>
      </div>

      {Math.abs(stats.tb.diff) > 0.01 && (
        <div className="note bad">
          <span>Trial Balance is out of balance by <b>{inr(Math.abs(stats.tb.diff))}</b>.</span>
          <button className="btn sm" onClick={() => navigate('tb')}>Open Trial Balance</button>
        </div>
      )}
      {stats.lowItems.length > 0 && (
        <div className="note warn">
          <span><b>{stats.lowItems.length} item(s)</b> at or below reorder level: {stats.lowItems.map((x) => x.name).join(', ')}</span>
          <button className="btn sm" onClick={() => navigate('stock')}>View Stock</button>
        </div>
      )}

      <div className="cards">
        <div className="card clickable" onClick={() => navigate('out-rec')}>
          <div className="k">Receivables</div>
          <div className="v">{inr0(stats.rec.total)}</div>
          <div className="bar"><i style={{ width: `${stats.recPct}%` }} /></div>
          <small className="muted">{stats.rec.bills.length} open · <b className="bad-txt">{inr0(stats.recOverdue)} overdue</b></small>
        </div>
        <div className="card clickable" onClick={() => navigate('out-pay')}>
          <div className="k">Payables</div>
          <div className="v">{inr0(stats.pay.total)}</div>
          <small className="muted">{stats.pay.bills.length} open vendor bills</small>
        </div>
        <div className="card clickable" onClick={() => navigate('brs')}>
          <div className="k">Bank &amp; Cash</div>
          <div className="v">{inr0(stats.bankCash)}</div>
          <small className="muted">Cash {inr0(stats.cash)} · Bank {inr0(stats.bankCash - stats.cash)}</small>
        </div>
        <div className="card clickable" onClick={() => navigate('pl')}>
          <div className="k">Net Profit</div>
          <div className={`v ${stats.pnl.netProfit >= 0 ? 'ok-txt' : 'bad-txt'}`}>{inr0(stats.pnl.netProfit)}</div>
          <small className="muted">Sales {inr0(stats.pnl.totSales)} · GP {inr0(stats.pnl.grossProfit)}</small>
        </div>
        <div className="card clickable" onClick={() => navigate('gst')}>
          <div className="k">Net GST Position</div>
          <div className={`v ${stats.gst.net.total > 0 ? 'warn-txt' : 'ok-txt'}`}>{inr0(Math.abs(stats.gst.net.total))}</div>
          <small className="muted">{stats.gst.net.total >= 0 ? 'Payable after ITC' : 'Excess ITC Credit'}</small>
        </div>
      </div>

      <div className="grid2">
        <div className="card flush">
          <div className="ph">
            <h2>Cash Flow (Bank &amp; Cash)</h2>
            <span className="sp" />
            <small className="muted">Last 6 months</small>
          </div>
          <div style={{ padding: 14 }}>
            <svg viewBox="0 0 430 156" width="100%" role="img" aria-label="Inflow vs outflow chart">
              {stats.cashFlow.map((d, i) => {
                const x = 18 + i * 69;
                return (
                  <g key={d.lbl}>
                    <rect x={x} y={130 - bh(d.inf)} width="24" height={bh(d.inf)} fill="var(--acc2)" rx="2">
                      <title>{`${d.lbl} Inflow: ${inr(d.inf)}`}</title>
                    </rect>
                    <rect x={x + 27} y={130 - bh(d.outf)} width="24" height={bh(d.outf)} fill="var(--acc)" rx="2">
                      <title>{`${d.lbl} Outflow: ${inr(d.outf)}`}</title>
                    </rect>
                    <text x={x + 25} y="148" textAnchor="middle" fontSize="11" fill="var(--mute)">{d.lbl}</text>
                  </g>
                );
              })}
            </svg>
            <div className="flex muted" style={{ fontSize: 12 }}>
              <span><span style={{ color: 'var(--acc2)' }}>■</span> Inflow</span>
              <span><span style={{ color: 'var(--acc)' }}>■</span> Outflow</span>
              <span className="sp" />
              <span>Balance Sheet: <b className={Math.abs(stats.bs.diff) < 0.01 ? 'ok-txt' : 'bad-txt'}>
                {Math.abs(stats.bs.diff) < 0.01 ? 'Balanced' : `Diff ${inr(stats.bs.diff)}`}
              </b></span>
            </div>
          </div>
        </div>
        <div className="card flush">
          <div className="ph">
            <h2>Top Expenses</h2>
            <span className="sp" />
            <button className="lk" onClick={() => navigate('pl')}>P&amp;L →</button>
          </div>
          {stats.expenses.length ? stats.expenses.map((x) => (
            <div className="exp-row" key={x.acc.code}>
              <button className="lk" onClick={() => navigate('ledger', { ledgerCode: x.acc.code })}>{x.acc.name}</button>
              <b className="num">{inr0(x.val)}</b>
            </div>
          )) : <div className="exp-row muted">No expenses in selected period.</div>}
        </div>
      </div>

      <div className="card flush">
        <div className="ph">
          <h2>Recent Vouchers</h2>
          <span className="sp" />
          <button className="lk" onClick={() => navigate('day')}>Open Daybook →</button>
        </div>
        <div className="wrap">
          <table className="tbl">
            <thead>
              <tr><th>Date</th><th>Voucher no.</th><th>Type</th><th>Particulars</th><th className="num">Amount</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {stats.recent.length ? stats.recent.map((v) => {
                const st = billStatus(data, v);
                return (
                  <tr key={v.no}>
                    <td>{fmtDate(v.date)}</td>
                    <td><button className="lk mono" onClick={() => navigate('vch', { editNo: v.no })}>{v.no}</button></td>
                    <td>{v.type}</td>
                    <td>{v.party ? <button className="lk" onClick={() => navigate('ledger', { ledgerCode: v.party })}>{accName(data, v.party)}</button> : (v.narr || v.type)}</td>
                    <td className="num">{inr(voucherTotal(v))}</td>
                    <td><span className={`badge ${st}`}>{st}</span></td>
                    <td className="num">
                      {['Sales', 'Credit Note', 'Debit Note'].includes(v.type) && (
                        <button className="btn sm" onClick={() => openInvoice(v.no)}>Print</button>
                      )}
                    </td>
                  </tr>
                );
              }) : <tr><td colSpan={7} className="muted">No vouchers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
