import type { CompanyData, Voucher } from './types';
import { accBy, accName, gstSummary, voucherTotal } from './engine';
import { csvCell, downloadFile, fmtDate, r2, xmlEsc } from './utils';

/** Official-format GSTR-1 JSON export (B2B, B2CS, CDNR, HSN) */
export function buildGstr1Json(d: CompanyData, from: string, to: string) {
  const g = gstSummary(d, from, to);
  const fpDate = to || from || new Date().toISOString().slice(0, 10);
  const fp = `${fpDate.slice(5, 7)}${fpDate.slice(0, 4)}`;

  const b2bByParty: Record<string, { ctin: string; inv: unknown[] }> = {};
  for (const v of g.b2bDocs) {
    const p = accBy(d, v.party);
    const ctin = p?.meta?.gstin || '';
    if (!ctin) continue;
    const bucket = (b2bByParty[ctin] ||= { ctin, inv: [] });
    const val = voucherTotal(v);
    bucket.inv.push({
      inum: v.no,
      idt: fmtDate(v.date),
      val: r2(val),
      pos: v.pos || d.co.state,
      rchrg: v.rcm ? 'Y' : 'N',
      inv_typ: 'R',
      itms: (v.items || []).map((it, idx) => {
        const isInter = v.taxMode === 'INTER';
        const h1 = r2(it.tax / 2);
        return {
          num: idx + 1,
          itm_det: {
            txval: r2(it.amount),
            rt: it.gst,
            iamt: isInter ? r2(it.tax) : 0,
            camt: isInter ? 0 : h1,
            samt: isInter ? 0 : r2(it.tax - h1),
            csamt: 0,
          },
        };
      }),
    });
  }

  const b2csMap: Record<string, { sply_ty: string; pos: string; rt: number; txval: number; iamt: number; camt: number; samt: number; csamt: number }> = {};
  for (const v of g.b2cDocs) {
    const pos = v.pos || d.co.state;
    const isInter = v.taxMode === 'INTER';
    for (const it of v.items || []) {
      const k = `${isInter ? 'INTER' : 'INTRA'}|${pos}|${it.gst}`;
      const row = (b2csMap[k] ||= { sply_ty: isInter ? 'INTER' : 'INTRA', pos, rt: it.gst, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 });
      row.txval = r2(row.txval + it.amount);
      if (isInter) row.iamt = r2(row.iamt + it.tax);
      else {
        const h1 = r2(it.tax / 2);
        row.camt = r2(row.camt + h1);
        row.samt = r2(row.samt + r2(it.tax - h1));
      }
    }
  }

  return {
    gstin: d.co.gstin || '',
    fp,
    gt: r2(g.out.taxable),
    cur_gt: r2(g.out.taxable),
    b2b: Object.values(b2bByParty),
    b2cs: Object.values(b2csMap),
    cdnr: g.cdnDocs
      .filter((v) => Boolean(accBy(d, v.party)?.meta?.gstin))
      .map((v) => ({
        ctin: accBy(d, v.party)?.meta?.gstin || '',
        nt_num: v.no,
        nt_dt: fmtDate(v.date),
        ntty: 'C',
        val: voucherTotal(v),
        pos: v.pos || d.co.state,
      })),
    hsn: {
      data: g.hsn.map((h, i) => ({
        num: i + 1,
        hsn_sc: h.hsn,
        uqc: h.uom.toUpperCase(),
        qty: h.qty,
        txval: h.taxable,
        iamt: h.igst,
        camt: h.cgst,
        samt: h.sgst,
        csamt: 0,
      })),
    },
  };
}

/** Tally-compatible XML export for Ledgers + Vouchers interoperability */
export function buildTallyXml(d: CompanyData): string {
  const tallyDate = (iso: string) => iso.replace(/-/g, '');
  const ledgers = d.acc.map((a) => `
    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <LEDGER NAME="${xmlEsc(a.name)}" ACTION="Create">
        <NAME>${xmlEsc(a.name)}</NAME>
        <PARENT>${xmlEsc(a.group)}</PARENT>
        <OPENINGBALANCE>${a.open === 0 ? 0 : (-a.open).toFixed(2)}</OPENINGBALANCE>
        ${a.meta?.gstin ? `<PARTYGSTIN>${xmlEsc(a.meta.gstin)}</PARTYGSTIN>` : ''}
      </LEDGER>
    </TALLYMESSAGE>`).join('');

  const vouchers = d.vch.map((v: Voucher) => `
    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER VCHTYPE="${xmlEsc(v.type)}" ACTION="Create">
        <DATE>${tallyDate(v.date)}</DATE>
        <VOUCHERTYPENAME>${xmlEsc(v.type)}</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${xmlEsc(v.no)}</VOUCHERNUMBER>
        <REFERENCE>${xmlEsc(v.ref || v.no)}</REFERENCE>
        <NARRATION>${xmlEsc(v.narr)}</NARRATION>
        ${v.lines.map((l) => {
          const isDr = l[1] > 0;
          const amt = isDr ? -l[1] : l[2];
          return `
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${xmlEsc(accName(d, l[0]))}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>${isDr ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
          <AMOUNT>${amt.toFixed(2)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`;
        }).join('')}
      </VOUCHER>
    </TALLYMESSAGE>`).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>${xmlEsc(d.co.name)}</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>${ledgers}${vouchers}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

export function exportCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const csv = [headers.map(csvCell).join(',')]
    .concat(rows.map((r) => r.map(csvCell).join(',')))
    .join('\n');
  downloadFile(filename, csv, 'text/csv;charset=utf-8');
}
