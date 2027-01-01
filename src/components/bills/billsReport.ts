import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/**
 * Builds a printable statement of the bills currently shown on the Bills screen
 * and opens the share sheet. Replaces the old `/api/bills/export` link, which
 * the backend does not implement (it returned 404 in the browser).
 */

const esc = (v: any) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const money = (v: any) => {
  const n = Number(v);
  return `₹${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const dateText = (v: any) => {
  if (!v) return '—';
  const s = String(v).trim();
  const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  const d = literal ? new Date(Number(literal[1]), Number(literal[2]) - 1, Number(literal[3])) : new Date(s);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export type BillsReportRow = {
  id: string;
  customer: string;
  phone?: string;
  eventDate?: string;
  status: string;
  total: number;
  paid: number;
  due: number;
};

export const buildBillsReportHtml = (
  rows: BillsReportRow[],
  periodLabel: string,
  totals: { total: number; paid: number; due: number }
) => {
  const body = rows
    .map(
      (r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>#${esc(String(r.id || '').slice(-6).toUpperCase())}</td>
        <td><strong>${esc(r.customer)}</strong>${r.phone ? `<br/><span class="muted">${esc(r.phone)}</span>` : ''}</td>
        <td>${esc(dateText(r.eventDate))}</td>
        <td><span class="pill ${esc(r.status.toLowerCase())}">${esc(r.status)}</span></td>
        <td class="num">${money(r.total)}</td>
        <td class="num paid">${money(r.paid)}</td>
        <td class="num due">${money(r.due)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #1C1C1E; padding: 28px; font-size: 12px; }
  h1 { margin: 0; font-size: 22px; color: #8B0A1F; }
  .sub { color: #5F6168; margin-top: 4px; }
  .cards { display: flex; gap: 12px; margin: 20px 0; }
  .card { flex: 1; border: 1px solid #E6E6EA; border-radius: 12px; padding: 12px 14px; }
  .card .label { font-size: 10px; letter-spacing: .8px; text-transform: uppercase; color: #5F6168; font-weight: 700; }
  .card .value { font-size: 18px; font-weight: 800; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; letter-spacing: .6px; text-transform: uppercase; color: #5F6168; border-bottom: 2px solid #E6E6EA; padding: 8px 6px; }
  td { border-bottom: 1px solid #EFEFF2; padding: 8px 6px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .paid { color: #1BA672; }
  .due { color: #E23744; }
  .muted { color: #9A9CA3; font-size: 11px; }
  .pill { padding: 2px 8px; border-radius: 99px; font-size: 10px; font-weight: 700; background: #F0F0F3; }
  .pill.paid { background: #E3F6EE; color: #1BA672; }
  .pill.partial { background: #E7EFFD; color: #2F6FED; }
  .pill.unpaid { background: #FDF1E1; color: #E5891A; }
  tfoot td { font-weight: 800; border-top: 2px solid #E6E6EA; border-bottom: none; }
</style></head>
<body>
  <h1>Srivatsasa & Koundinya Caterers — Bills Statement</h1>
  <div class="sub">${esc(periodLabel)} · ${rows.length} ${rows.length === 1 ? 'bill' : 'bills'} · generated ${esc(dateText(new Date()))}</div>
  <div class="cards">
    <div class="card"><div class="label">Invoiced</div><div class="value">${money(totals.total)}</div></div>
    <div class="card"><div class="label">Collected</div><div class="value paid">${money(totals.paid)}</div></div>
    <div class="card"><div class="label">Outstanding</div><div class="value due">${money(totals.due)}</div></div>
  </div>
  <table>
    <thead><tr><th>#</th><th>Bill</th><th>Customer</th><th>Event</th><th>Status</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Due</th></tr></thead>
    <tbody>${body || '<tr><td colspan="8" class="muted">No bills in this period.</td></tr>'}</tbody>
    <tfoot><tr><td colspan="5">Total</td><td class="num">${money(totals.total)}</td><td class="num paid">${money(totals.paid)}</td><td class="num due">${money(totals.due)}</td></tr></tfoot>
  </table>
</body></html>`;
};

export async function shareBillsReport(
  rows: BillsReportRow[],
  periodLabel: string,
  totals: { total: number; paid: number; due: number }
) {
  const html = buildBillsReportHtml(rows, periodLabel, totals);
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Bills statement — ${periodLabel}`,
    UTI: 'com.adobe.pdf',
  });
}
